import "server-only";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { db } from "@/lib/db";
import { storage } from "@/lib/storage";

export const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
/** sharp format names. AVIF shows up as "heif" with AV1 compression (checked below). GIF: first frame. */
const ALLOWED = new Set(["jpeg", "png", "webp", "gif"]);
export const IMAGE_SIZES = { thumb: 200, medium: 600, large: 1200 } as const;
export type ImageSize = keyof typeof IMAGE_SIZES;

export const imageUrl = (key: string, size: ImageSize = "medium") => storage().url(`${key}-${size}.webp`);

export class ImageError extends Error {}

/**
 * Validates an upload by its content (not the file name), then stores WebP versions in
 * three widths. EXIF data (GPS etc.) is dropped; orientation is applied first.
 */
export async function processUpload(data: Buffer) {
  if (data.length > IMAGE_MAX_BYTES) throw new ImageError("Images can be at most 10 MB.");
  let meta: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try {
    meta = await sharp(data).metadata();
  } catch {
    throw new ImageError("This file is not an image.");
  }
  // The content decides, not the file name: a ".jpeg" saved from a website is often AVIF or WebP inside.
  const avif = meta.format === "heif" && meta.compression === "av1";
  if (meta.format === "heif" && !avif) {
    throw new ImageError("This is an iPhone HEIC photo (whatever its name says), which can't be read here. Export it as JPG first: on a Mac open it in Preview → File → Export → JPEG; on the iPhone set Settings → Camera → Formats → Most Compatible.");
  }
  if (!meta.format || !(ALLOWED.has(meta.format) || avif)) {
    throw new ImageError(`This file is really a ${meta.format ? meta.format.toUpperCase() : "unknown"} image, whatever its name says. Use JPG, PNG, WebP, AVIF or GIF.`);
  }
  if ((meta.width ?? 0) < 200 || (meta.height ?? 0) < 200) {
    throw new ImageError(`This image is only ${meta.width ?? 0} × ${meta.height ?? 0} px; it must be at least 200 × 200 px.`);
  }
  if ((meta.width ?? 0) * (meta.height ?? 0) > 50_000_000) throw new ImageError("Image is too large (over 50 megapixels).");

  const d = new Date();
  const key = `products/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${randomUUID()}`;
  let large = { width: 0, height: 0 };
  for (const [size, width] of Object.entries(IMAGE_SIZES) as [ImageSize, number][]) {
    const { data: out, info } = await sharp(data)
      .rotate()
      .resize({ width, height: width, fit: "inside", withoutEnlargement: true })
      .flatten(size === "thumb" ? { background: "#ffffff" } : false)
      .webp({ quality: size === "thumb" ? 75 : 82 })
      .toBuffer({ resolveWithObject: true });
    await storage().put(`${key}-${size}.webp`, out, "image/webp");
    if (size === "large") large = { width: info.width, height: info.height };
  }
  return { key, ...large };
}

export async function deleteImageFiles(key: string) {
  await Promise.all(Object.keys(IMAGE_SIZES).map((s) => storage().delete(`${key}-${s}.webp`)));
}

/** Copies an image's files under a new key (used by "Duplicate product"). */
export async function copyImageFiles(key: string) {
  const d = new Date();
  const newKey = `products/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${randomUUID()}`;
  for (const s of Object.keys(IMAGE_SIZES)) {
    const buf = await storage().get(`${key}-${s}.webp`);
    if (buf) await storage().put(`${newKey}-${s}.webp`, buf, "image/webp");
  }
  return newKey;
}

/** Images uploaded for a product form that was never saved. Removed after a day. */
export async function cleanupOrphanImages() {
  const old = await db.productImage.findMany({
    where: { productId: null, createdAt: { lt: new Date(Date.now() - 86_400_000) } },
    select: { id: true, key: true },
    take: 200,
  });
  for (const img of old) await deleteImageFiles(img.key);
  if (old.length) await db.productImage.deleteMany({ where: { id: { in: old.map((i) => i.id) } } });
}
