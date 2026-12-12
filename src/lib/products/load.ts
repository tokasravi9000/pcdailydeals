import "server-only";
import { connection } from "next/server";
import { flattenTree } from "@/lib/admin/categories";
import { db } from "@/lib/db";
import { productPath } from "@/lib/catalog/paths";
import { imageUrl } from "./images";
import { paiseToRupees, type ProductInput, type SpecFieldDef } from "./schema";

export type CategoryOption = { id: string; label: string; slug: string; isDigital: boolean; fields: SpecFieldDef[] };

/** Everything the product form needs besides the product: categories with their spec templates, brands, shops. */
export async function getProductFormOptions() {
  await connection();
  const [cats, fields, brands, shops, groups] = await Promise.all([
    db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    db.specField.findMany({ orderBy: [{ sortOrder: "asc" }, { label: "asc" }] }),
    db.brand.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.shop.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, active: true, digitalSellerType: true, defaultShipping: true, freeShippingFrom: true } }),
    db.variantGroup.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, _count: { select: { products: true } } } }),
  ]);
  const byId = new Map(cats.map((c) => [c.id, c]));
  const chain = (id: string) => {
    const out = [];
    let cur = byId.get(id);
    while (cur && out.length < 10) {
      out.unshift(cur);
      cur = cur.parentId ? byId.get(cur.parentId) : undefined;
    }
    return out;
  };
  const categories: CategoryOption[] = flattenTree(cats)
    .filter(({ depth }) => depth > 1) // products live in categories, not in top-level groups
    .map(({ c }) => {
      const ch = chain(c.id);
      const eff = new Map<string, SpecFieldDef>();
      for (const a of ch) for (const f of fields) if (f.categoryId === a.id) eff.set(f.key, f);
      return {
        id: c.id,
        slug: c.slug,
        isDigital: ch.some((x) => x.isDigital),
        label: ch.map((x) => x.name).join(" › ") + (c.active ? "" : " (inactive)"),
        fields: [...eff.values()].map(({ key, label, group, type, unit, options, required }) => ({ key, label, group, type, unit, options, required })),
      };
    });
  return {
    categories,
    brands,
    shops: shops.map((s) => ({
      id: s.id, name: s.active ? s.name : `${s.name} (inactive)`, digitalSellerType: s.digitalSellerType,
      defaultShipping: s.defaultShipping, freeShippingFrom: s.freeShippingFrom,
    })),
    variantGroups: groups.map((g) => ({ id: g.id, name: `${g.name} (${g._count.products})` })),
  };
}
export type ProductFormOptions = Awaited<ReturnType<typeof getProductFormOptions>>;

export function emptyProductInput(categoryId = ""): ProductInput {
  return {
    name: "", slug: "", categoryId, brandId: "", type: "PHYSICAL", ean: "", mpn: "", model: "",
    shortDescription: "", description: "", status: "DRAFT", releasedAt: "", specs: {}, images: [], offers: [],
    metaTitle: "", metaDescription: "", canonicalUrl: "", ogImageUrl: "", noindex: false,
    related: [], compatible: [], variantGroupId: "", variantGroupName: "",
  };
}

/** A product as form values, plus read-only facts shown next to the form. */
export async function getProductForEdit(id: string) {
  await connection();
  const p = await db.product.findUnique({
    where: { id },
    include: {
      category: { select: { slug: true } },
      identifiers: { orderBy: { id: "asc" } },
      images: { orderBy: { sortOrder: "asc" } },
      offers: { include: { source: { select: { name: true, adapter: true } } }, orderBy: [{ hidden: "asc" }, { total: "asc" }] },
      relations: { include: { related: { select: { id: true, name: true, slug: true, category: { select: { slug: true } } } } }, orderBy: { sortOrder: "asc" } },
      mergedInto: { select: { id: true, name: true } },
    },
  });
  if (!p) return null;
  const eans = p.identifiers.filter((i) => i.type === "EAN").map((i) => i.value);
  const rel = (type: "RELATED" | "COMPATIBLE") =>
    p.relations.filter((r) => r.type === type).map((r) => ({ id: r.related.id, name: r.related.name, path: productPath(r.related.category.slug, r.related.slug) }));

  const values: ProductInput = {
    id: p.id,
    name: p.name,
    slug: p.slug,
    categoryId: p.categoryId,
    brandId: p.brandId ?? "",
    type: p.type,
    ean: eans[0] ?? "",
    mpn: p.mpn ?? "",
    model: p.model ?? "",
    shortDescription: p.shortDescription ?? "",
    description: p.description ?? "",
    status: p.status === "MERGED" ? "ARCHIVED" : p.status,
    releasedAt: p.releasedAt ? p.releasedAt.toISOString().slice(0, 10) : "",
    specs: (p.specs ?? {}) as ProductInput["specs"],
    images: p.images.map((i) => ({ id: i.id, key: i.key, alt: i.alt, thumb: imageUrl(i.key, "thumb"), medium: imageUrl(i.key, "medium") })),
    offers: p.offers.map((o) => ({
      id: o.id,
      origin: o.source.adapter === "manual" ? "manual" : "feed",
      sourceName: o.source.name,
      shopId: o.shopId,
      url: o.url,
      affiliateUrl: o.affiliateUrl ?? "",
      price: paiseToRupees(o.price),
      shipping: paiseToRupees(o.shipping),
      stock: o.stock,
      deliveryDays: o.deliveryDays === null ? "" : String(o.deliveryDays),
      condition: o.condition,
      sellerType: o.sellerType ?? "",
      active: !o.hidden,
    })),
    metaTitle: p.metaTitle ?? "",
    metaDescription: p.metaDescription ?? "",
    canonicalUrl: p.canonicalUrl ?? "",
    ogImageUrl: p.ogImageUrl ?? "",
    noindex: p.noindex,
    related: rel("RELATED"),
    compatible: rel("COMPATIBLE"),
    variantGroupId: p.variantGroupId ?? "",
    variantGroupName: "",
  };
  return {
    values,
    meta: {
      path: productPath(p.category.slug, p.slug),
      status: p.status,
      mergedInto: p.mergedInto,
      otherEans: eans.slice(1),
      updatedAt: p.updatedAt.toISOString(),
      lowestTotal: p.lowestTotal,
      offerCount: p.offerCount,
    },
  };
}
