import { auth } from "@/auth";
import { db } from "@/lib/db";
import { cleanupOrphanImages, ImageError, imageUrl, processUpload } from "@/lib/products/images";

/**
 * POST one image (multipart field "file"). Admins only. Returns the stored image; it belongs
 * to no product until the product form is saved.
 */
export async function POST(request: Request) {
  const session = await auth();
  if (session?.user?.role !== "ADMIN" && session?.user?.role !== "EDITOR") return Response.json({ error: "Forbidden" }, { status: 403 });

  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get("file");
  } catch {
    return Response.json({ error: "Upload failed." }, { status: 400 });
  }
  if (!(file instanceof File) || file.size === 0) return Response.json({ error: "No file received." }, { status: 400 });

  try {
    const { key, width, height } = await processUpload(Buffer.from(await file.arrayBuffer()));
    const alt = file.name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").slice(0, 120);
    const img = await db.productImage.create({ data: { key, width, height, alt: "" } });
    void cleanupOrphanImages().catch(() => {});
    return Response.json({ id: img.id, key, width, height, alt: "", suggestedAlt: alt, thumb: imageUrl(key, "thumb"), medium: imageUrl(key, "medium") });
  } catch (e) {
    if (e instanceof ImageError) return Response.json({ error: e.message }, { status: 400 });
    console.error("[image upload]", e);
    return Response.json({ error: "The image could not be processed." }, { status: 500 });
  }
}
