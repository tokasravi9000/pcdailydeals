"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { audit } from "@/lib/admin/audit";
import { addError, formValues, orNull, splitList, str, urlOrPath, zodErrors, type FormState } from "@/lib/admin/form";
import { requireStaff } from "@/lib/auth/session";
import { CATALOG_TAG } from "@/lib/catalog/tags";
import { db } from "@/lib/db";
import { SLUG_RE, slugify } from "@/lib/slug";

const brandSchema = z.object({
  name: z.string().min(1, "Enter the brand name.").max(60),
  slug: z.string().min(1).max(60).regex(SLUG_RE, "Lower-case letters, numbers and hyphens only."),
  logoUrl: urlOrPath,
  aliases: z.array(z.string().max(60)).max(30, "At most 30 aliases."),
});

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

export async function saveBrandAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireStaff();
  const values = formValues(fd);
  const id = str(fd, "id") || null;
  const name = str(fd, "name");
  const raw = {
    name,
    slug: str(fd, "slug").toLowerCase() || slugify(name),
    logoUrl: str(fd, "logoUrl"),
    aliases: splitList(str(fd, "aliases"), /[\n,]/),
  };
  const parsed = brandSchema.safeParse(raw);
  const errors = parsed.success ? {} : zodErrors(parsed.error);

  const others = await db.brand.findMany({ where: id ? { id: { not: id } } : {}, select: { name: true, slug: true, aliases: true } });
  if (id && !(await db.brand.findUnique({ where: { id }, select: { id: true } }))) return { message: "This brand no longer exists." };
  if (others.some((b) => b.slug === raw.slug)) addError(errors, "slug", "Another brand already uses this slug.");
  // Every spelling must point to one brand only, or feed brand names become ambiguous.
  const taken = new Map<string, string>();
  for (const b of others) for (const s of [b.name, ...b.aliases]) taken.set(norm(s), b.name);
  if (taken.has(norm(name))) addError(errors, "name", `“${taken.get(norm(name))}” already has this name or alias.`);
  for (const a of raw.aliases) {
    if (taken.has(norm(a))) addError(errors, "aliases", `“${a}” already belongs to ${taken.get(norm(a))}.`);
  }
  if (Object.keys(errors).length || !parsed.success) return { errors, values };

  const data = {
    name: parsed.data.name,
    slug: parsed.data.slug,
    logoUrl: orNull(parsed.data.logoUrl),
    aliases: parsed.data.aliases.filter((a) => norm(a) !== norm(parsed.data.name)),
  };
  if (id) {
    await db.brand.update({ where: { id }, data });
    await audit(admin.id, "brand.update", "Brand", id, data);
  } else {
    const created = await db.brand.create({ data });
    await audit(admin.id, "brand.create", "Brand", created.id, data);
  }
  updateTag(CATALOG_TAG);
  if (!id) redirect(`/admin/brands?created=${encodeURIComponent(data.name)}`);
  return { ok: true, message: "Saved.", values };
}

export async function deleteBrandAction(id: string) {
  const admin = await requireStaff();
  const brand = await db.brand.findUnique({ where: { id }, include: { _count: { select: { products: true } } } });
  if (!brand) redirect("/admin/brands");
  if (brand._count.products) redirect(`/admin/brands/${id}?error=has-products`);
  await db.brand.delete({ where: { id } });
  await audit(admin.id, "brand.delete", "Brand", id, { name: brand.name });
  updateTag(CATALOG_TAG);
  redirect("/admin/brands?deleted=1");
}
