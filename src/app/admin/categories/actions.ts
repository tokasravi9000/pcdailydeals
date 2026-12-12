"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { CATEGORY_ICONS } from "@/components/brand/category-icon";
import { audit } from "@/lib/admin/audit";
import { depthOf, descendantIdsOf, MAX_DEPTH, RESERVED_SLUGS, subtreeHeight } from "@/lib/admin/categories";
import { addError, bool, formValues, orNull, splitList, str, urlOrPath, zodErrors, type FormState } from "@/lib/admin/form";
import { requireStaff } from "@/lib/auth/session";
import { RESERVED_PARAMS } from "@/lib/catalog/filters";
import { CATALOG_TAG } from "@/lib/catalog/tags";
import { db } from "@/lib/db";
import { SpecType } from "@/generated/prisma/enums";
import { SLUG_RE, slugify } from "@/lib/slug";

// ───────────────────────── categories ─────────────────────────

const categorySchema = z.object({
  name: z.string().min(2, "Enter a name (at least 2 characters).").max(80),
  shortName: z.string().max(40),
  slug: z
    .string()
    .min(2, "At least 2 characters.")
    .max(60, "At most 60 characters.")
    .regex(SLUG_RE, "Use lower-case letters, numbers and single hyphens, e.g. gaming-laptops.")
    .refine((s) => !RESERVED_SLUGS.has(s), "This word is reserved for a page of the site. Pick another slug."),
  parentId: z.string(),
  icon: z.string().refine((v) => v === "" || v in CATEGORY_ICONS, "Pick an icon from the list."),
  intro: z.string().max(1000),
  imageUrl: urlOrPath,
  metaTitle: z.string().max(70, "Search engines cut titles after ~60–70 characters."),
  metaDescription: z.string().max(170, "Search engines cut descriptions after ~160 characters."),
});

export async function saveCategoryAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireStaff();
  const values = formValues(fd);
  const id = str(fd, "id") || null;
  const name = str(fd, "name");
  const raw = {
    name,
    shortName: str(fd, "shortName"),
    slug: str(fd, "slug").toLowerCase() || slugify(name),
    parentId: str(fd, "parentId"),
    icon: str(fd, "icon"),
    intro: str(fd, "intro"),
    imageUrl: str(fd, "imageUrl"),
    metaTitle: str(fd, "metaTitle"),
    metaDescription: str(fd, "metaDescription"),
  };
  const parsed = categorySchema.safeParse(raw);
  const errors = parsed.success ? {} : zodErrors(parsed.error);

  const all = await db.category.findMany({ select: { id: true, slug: true, parentId: true, name: true, sortOrder: true } });
  const existing = id ? all.find((c) => c.id === id) : undefined;
  if (id && !existing) return { message: "This category no longer exists." };

  // Parent: must exist, no cycles, and the whole branch must stay within MAX_DEPTH levels.
  const parentId = raw.parentId || null;
  if (parentId) {
    const parent = all.find((c) => c.id === parentId);
    if (!parent) addError(errors, "parentId", "That parent category no longer exists.");
    else if (id && (parentId === id || descendantIdsOf(all, id).has(parentId))) {
      addError(errors, "parentId", "A category can't be placed inside itself or one of its sub-categories.");
    } else {
      const height = id ? subtreeHeight(all, id) : 1;
      if (depthOf(all, parentId) + height > MAX_DEPTH) {
        addError(errors, "parentId", `Categories can be at most ${MAX_DEPTH} levels deep (group → category → sub-category).`);
      }
    }
  }

  // Slug: unique, and a sub-category's URL (/<parent>/<slug>) must not hide a product page.
  const slug = raw.slug;
  if (!errors.slug) {
    if (all.some((c) => c.slug === slug && c.id !== id)) addError(errors, "slug", "Another category already uses this slug.");
    const isSub = parentId !== null && depthOf(all, parentId) >= 2;
    if (isSub) {
      const clash = await db.product.findFirst({ where: { categoryId: parentId!, slug }, select: { name: true } });
      if (clash) addError(errors, "slug", `The parent category has a product with this slug ("${clash.name}"). Pick another slug.`);
    }
  }
  if (Object.keys(errors).length || !parsed.success) return { errors, values: { ...values, slug } };

  const d = parsed.data;
  const data = {
    name: d.name,
    shortName: orNull(d.shortName),
    slug,
    parentId,
    icon: orNull(d.icon),
    intro: orNull(d.intro),
    imageUrl: orNull(d.imageUrl),
    metaTitle: orNull(d.metaTitle),
    metaDescription: orNull(d.metaDescription),
    isDigital: bool(fd, "isDigital"),
    showInMenu: bool(fd, "showInMenu"),
    active: bool(fd, "active"),
  };

  let savedId: string;
  if (existing) {
    await db.$transaction(async (tx) => {
      // The slug now belongs to this category; an old redirect with that slug must go.
      await tx.categorySlugHistory.deleteMany({ where: { slug } });
      if (existing.slug !== slug) {
        await tx.categorySlugHistory.create({ data: { slug: existing.slug, categoryId: existing.id } });
      }
      if (existing.parentId !== parentId) {
        const siblings = all.filter((c) => c.parentId === parentId);
        Object.assign(data, { sortOrder: Math.max(0, ...siblings.map((c) => c.sortOrder)) + 10 });
      }
      await tx.category.update({ where: { id: existing.id }, data });
    });
    savedId = existing.id;
    await audit(admin.id, "category.update", "Category", savedId, { ...data, previousSlug: existing.slug });
  } else {
    const siblings = all.filter((c) => c.parentId === parentId);
    const created = await db.$transaction(async (tx) => {
      await tx.categorySlugHistory.deleteMany({ where: { slug } });
      return tx.category.create({
        data: { ...data, sortOrder: Math.max(0, ...siblings.map((c) => c.sortOrder)) + 10 },
      });
    });
    savedId = created.id;
    await audit(admin.id, "category.create", "Category", savedId, data);
  }

  updateTag(CATALOG_TAG);
  if (!existing) redirect(`/admin/categories/${savedId}?created=1`);
  return { ok: true, message: existing.slug !== slug ? "Saved. The old URL now redirects to the new one." : "Saved.", values: { ...values, slug } };
}

export async function deleteCategoryAction(id: string) {
  const admin = await requireStaff();
  const cat = await db.category.findUnique({
    where: { id },
    include: { _count: { select: { products: true, children: true } } },
  });
  if (!cat) redirect("/admin/categories");
  if (cat._count.products || cat._count.children) redirect(`/admin/categories/${id}?error=not-empty`);
  await db.category.delete({ where: { id } });
  await audit(admin.id, "category.delete", "Category", id, { slug: cat.slug, name: cat.name });
  updateTag(CATALOG_TAG);
  redirect("/admin/categories?deleted=1");
}

/** Swap with the previous/next sibling. Sort orders are renumbered 10, 20, 30 … */
export async function moveCategoryAction(id: string, direction: "up" | "down") {
  const admin = await requireStaff();
  const cat = await db.category.findUnique({ where: { id }, select: { parentId: true } });
  if (!cat) return;
  const siblings = await db.category.findMany({
    where: { parentId: cat.parentId },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true },
  });
  const i = siblings.findIndex((s) => s.id === id);
  const j = direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= siblings.length) return;
  [siblings[i], siblings[j]] = [siblings[j], siblings[i]];
  await db.$transaction(siblings.map((s, n) => db.category.update({ where: { id: s.id }, data: { sortOrder: (n + 1) * 10 } })));
  await audit(admin.id, "category.reorder", "Category", id, { direction });
  updateTag(CATALOG_TAG);
}

// ───────────────────────── spec fields ─────────────────────────

const KEY_RE = /^[a-z][a-z0-9_]*$/;

const specFieldSchema = z
  .object({
    key: z
      .string()
      .min(2, "At least 2 characters.")
      .max(40)
      .regex(KEY_RE, "Lower-case letters, numbers and _ only, starting with a letter (e.g. vram_gb).")
      .refine((k) => !RESERVED_PARAMS.includes(k), `These keys are used by the site's filters: ${RESERVED_PARAMS.join(", ")}.`)
      .refine((k) => !/_(min|max)$/.test(k), "Keys can't end in _min or _max (used for range filters)."),
    label: z.string().min(1, "Enter a label.").max(60),
    group: z.string().max(40),
    type: z.enum(SpecType),
    unit: z.string().max(20),
    options: z.array(z.string().max(80)).max(100, "At most 100 options."),
    sortOrder: z.coerce.number().int().min(0).max(100000),
  })
  .refine((f) => !(f.type === "ENUM" || f.type === "MULTI") || f.options.length > 0, {
    path: ["options"],
    message: "List the allowed values, one per line.",
  });

export async function saveSpecFieldAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireStaff();
  const categoryId = str(fd, "categoryId");
  if (!(await db.category.findUnique({ where: { id: categoryId }, select: { id: true } }))) {
    return { message: "This category no longer exists." };
  }
  const values = formValues(fd);
  const fieldId = str(fd, "fieldId") || null;
  const existing = fieldId ? await db.specField.findUnique({ where: { id: fieldId } }) : null;
  if (fieldId && (!existing || existing.categoryId !== categoryId)) return { message: "This field no longer exists." };

  const raw = {
    key: existing?.key ?? str(fd, "key").toLowerCase(), // keys are fixed once created: product data uses them
    label: str(fd, "label"),
    group: str(fd, "group"),
    type: str(fd, "type"),
    unit: str(fd, "unit"),
    options: splitList(str(fd, "options")),
    sortOrder: str(fd, "sortOrder") || "0",
  };
  const parsed = specFieldSchema.safeParse(raw);
  const errors = parsed.success ? {} : zodErrors(parsed.error);

  if (!existing && !errors.key) {
    // A key may exist once per branch: not in this category, its ancestors or its sub-categories.
    const all = await db.category.findMany({ select: { id: true, parentId: true, name: true, sortOrder: true } });
    const ancestors: string[] = [];
    let cur = all.find((c) => c.id === categoryId);
    while (cur?.parentId && !ancestors.includes(cur.parentId)) {
      ancestors.push(cur.parentId);
      cur = all.find((c) => c.id === cur!.parentId);
    }
    const branch = [categoryId, ...ancestors, ...descendantIdsOf(all, categoryId)];
    const clash = await db.specField.findFirst({
      where: { key: raw.key, categoryId: { in: branch } },
      select: { category: { select: { name: true } } },
    });
    if (clash) addError(errors, "key", `"${clash.category.name}" already has a field with this key (fields are inherited by sub-categories).`);
  }
  if (Object.keys(errors).length || !parsed.success) return { errors, values };

  const d = parsed.data;
  const data = {
    label: d.label,
    group: orNull(d.group),
    type: d.type,
    unit: orNull(d.unit),
    options: d.type === "ENUM" || d.type === "MULTI" ? d.options : [],
    sortOrder: d.sortOrder,
    filterable: bool(fd, "filterable"),
    matchKey: bool(fd, "matchKey"),
    showInCard: bool(fd, "showInCard"),
    required: bool(fd, "required"),
  };
  if (existing) {
    await db.specField.update({ where: { id: existing.id }, data });
    await audit(admin.id, "specField.update", "SpecField", existing.id, { categoryId, key: existing.key, ...data });
  } else {
    const created = await db.specField.create({ data: { ...data, key: d.key, categoryId } });
    await audit(admin.id, "specField.create", "SpecField", created.id, { categoryId, key: d.key, ...data });
  }
  updateTag(CATALOG_TAG);
  return existing ? { ok: true, message: `"${d.label}" saved.`, values } : { ok: true, message: `"${d.label}" added.` };
}

export async function deleteSpecFieldAction(categoryId: string, fieldId: string) {
  const admin = await requireStaff();
  const field = await db.specField.findUnique({ where: { id: fieldId } });
  if (!field || field.categoryId !== categoryId) return;
  await db.specField.delete({ where: { id: fieldId } });
  await audit(admin.id, "specField.delete", "SpecField", fieldId, { categoryId, key: field.key });
  updateTag(CATALOG_TAG);
}
