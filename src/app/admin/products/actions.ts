"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { audit } from "@/lib/admin/audit";
import { requireStaff } from "@/lib/auth/session";
import { CATALOG_TAG } from "@/lib/catalog/tags";
import { db } from "@/lib/db";
import { refreshProducts } from "@/lib/feeds/aggregate";
import { slugify } from "@/lib/slug";
import { findDuplicates, searchProducts } from "@/lib/products/duplicates";
import { copyImageFiles, deleteImageFiles } from "@/lib/products/images";
import { getProductForEdit } from "@/lib/products/load";
import { saveProduct, type SaveIntent, type SaveResult } from "@/lib/products/save";
import type { ProductInput } from "@/lib/products/schema";
import { syncProductToSearch, removeProductFromSearch } from "@/lib/search/sync";

export async function saveProductAction(
  input: unknown,
  intent: SaveIntent,
): Promise<SaveResult & { values?: ProductInput; updatedAt?: string; lowestTotal?: number | null }> {
  const admin = await requireStaff();
  const result = await saveProduct(input, intent, admin.id);
  if (!result.ok) return result;
  // Product page, category lists and the home page all read the catalogue cache.
  updateTag(CATALOG_TAG);
  await syncProductToSearch(result.id).catch((e) => console.warn("[search]", e instanceof Error ? e.message : e));
  // Fresh values: new offers and images now have IDs, so the next save updates instead of adding.
  const fresh = await getProductForEdit(result.id);
  return { ...result, values: fresh?.values, updatedAt: fresh?.meta.updatedAt, lowestTotal: fresh?.meta.lowestTotal };
}

export async function checkDuplicatesAction(q: { id?: string; ean?: string; mpn?: string; brandId?: string; name?: string }) {
  await requireStaff();
  return findDuplicates(q);
}

export async function searchProductsAction(query: string, excludeId?: string) {
  await requireStaff();
  if (query.trim().length < 2) return [];
  return searchProducts(query, excludeId);
}

/** "Add new brand" inside the product form. */
export async function createBrandInlineAction(name: string): Promise<{ ok: true; id: string; name: string } | { ok: false; message: string }> {
  const admin = await requireStaff();
  const clean = name.trim().replace(/\s+/g, " ").slice(0, 60);
  if (clean.length < 1) return { ok: false, message: "Enter the brand name." };
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const all = await db.brand.findMany({ select: { id: true, name: true, aliases: true } });
  const same = all.find((b) => [b.name, ...b.aliases].some((x) => norm(x) === norm(clean)));
  if (same) return { ok: true, id: same.id, name: same.name };
  let slug = slugify(clean) || "brand";
  for (let i = 2; await db.brand.findUnique({ where: { slug } }); i++) slug = `${slugify(clean)}-${i}`;
  const b = await db.brand.create({ data: { name: clean, slug, aliases: [] } });
  await audit(admin.id, "brand.create", "Brand", b.id, { name: clean, from: "product form" });
  updateTag(CATALOG_TAG);
  return { ok: true, id: b.id, name: b.name };
}

/** Copy as a new draft: same data, specs and images; no identifiers or offers (those belong to one product). */
export async function duplicateProductAction(id: string) {
  const admin = await requireStaff();
  const p = await db.product.findUnique({ where: { id }, include: { images: { orderBy: { sortOrder: "asc" } } } });
  if (!p) redirect("/admin/products");
  let slug = `${p.slug}-copy`;
  for (let i = 2; await db.product.findFirst({ where: { categoryId: p.categoryId, slug } }); i++) slug = `${p.slug}-copy-${i}`;
  const copy = await db.product.create({
    data: {
      name: `${p.name} (copy)`, slug, categoryId: p.categoryId, brandId: p.brandId, type: p.type, model: p.model,
      matchTitle: p.matchTitle, specs: p.specs ?? {}, status: "DRAFT", releasedAt: p.releasedAt,
      shortDescription: p.shortDescription, description: p.description, variantGroupId: p.variantGroupId,
      imageUrl: p.imageSource === "admin upload" ? null : p.imageUrl, imageSource: p.imageSource === "admin upload" ? null : p.imageSource,
    },
  });
  for (const img of p.images) {
    const key = await copyImageFiles(img.key);
    await db.productImage.create({ data: { productId: copy.id, key, alt: img.alt, width: img.width, height: img.height, sortOrder: img.sortOrder } });
  }
  const main = await db.productImage.findFirst({ where: { productId: copy.id }, orderBy: { sortOrder: "asc" } });
  if (main) await db.product.update({ where: { id: copy.id }, data: { imageUrl: `/uploads/${main.key}-medium.webp`, imageSource: "admin upload" } });
  await audit(admin.id, "product.duplicate", "Product", copy.id, { from: id });
  redirect(`/admin/products/${copy.id}/edit?duplicated=1`);
}

/**
 * Deletes a product. Feed offers go back to the matching queue; hand-typed offers are deleted.
 * Products used in saved PC builds can only be archived.
 */
export async function deleteProductAction(id: string, returnTo = "/admin/products") {
  const admin = await requireStaff();
  const p = await db.product.findUnique({ where: { id }, include: { images: true, _count: { select: { buildItems: true, alerts: true } } } });
  if (!p) redirect(returnTo);
  if (p._count.buildItems) redirect(`/admin/products/${id}/edit?error=in-builds`);
  const manual = await db.source.findFirst({ where: { adapter: "manual" }, select: { id: true } });
  await db.$transaction([
    db.offer.deleteMany({ where: { productId: id, sourceId: manual?.id ?? "-" } }),
    db.offer.updateMany({ where: { productId: id }, data: { productId: null, matchStatus: "UNMATCHED", matchMethod: null, matchConfidence: null, matchedAt: null } }),
    db.product.updateMany({ where: { mergedIntoId: id }, data: { mergedIntoId: null, status: "ARCHIVED" } }),
    db.productImage.deleteMany({ where: { productId: id } }),
    db.product.delete({ where: { id } }),
  ]);
  for (const img of p.images) await deleteImageFiles(img.key);
  await db.variantGroup.deleteMany({ where: { products: { none: {} } } });
  await audit(admin.id, "product.delete", "Product", id, { name: p.name, alerts: p._count.alerts });
  await removeProductFromSearch(id).catch(() => {});
  updateTag(CATALOG_TAG);
  redirect(`${returnTo}${returnTo.includes("?") ? "&" : "?"}deleted=${encodeURIComponent(p.name)}`);
}

/** Bulk status change from the list. */
export async function setProductStatusAction(id: string, status: "DRAFT" | "PUBLISHED" | "ARCHIVED") {
  const admin = await requireStaff();
  await db.product.update({ where: { id }, data: { status } });
  await refreshProducts([id]);
  await audit(admin.id, "product.status", "Product", id, { status });
  await syncProductToSearch(id).catch(() => {});
  updateTag(CATALOG_TAG);
}
