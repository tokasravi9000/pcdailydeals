import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { CategoryView } from "@/components/listing/category-view";
import { ProductView } from "@/components/product/product-view";
import { categoryIndex, getAllCategories } from "@/lib/catalog/categories";
import { productPath, withQuery } from "@/lib/catalog/paths";
import { getAllProductRoutes, getProductPage, getProductRedirect } from "@/lib/catalog/product";
import { resolveCategory } from "@/lib/catalog/resolve";
import { formatINR } from "@/lib/money";

/**
 * Blocking on purpose: the param decides between 200, 404 and a 308 canonical redirect,
 * and search engines must get those real status codes. Pages are prerendered from
 * cached data, so the block is short.
 */
export const instant = false;

/**
 * Two kinds of page share this route:
 *   /<parent>/<sub-category>   e.g. /laptops/gaming-laptops
 *   /<category>/<product>      e.g. /gpu/zotac-gaming-geforce-rtx-5070-twin-edge-oc-12gb
 * A sub-category wins if both exist (the admin keeps slugs distinct).
 */
export async function generateStaticParams() {
  const [products, all] = await Promise.all([getAllProductRoutes(), getAllCategories()]);
  const idx = categoryIndex(all);
  const subcategories = all
    .filter((c) => c.parentId && idx.path(c).split("/").length === 3)
    .map((c) => ({ category: idx.byId.get(c.parentId!)!.slug, slug: c.slug }));
  const params = [...subcategories, ...products];
  // Cache Components needs at least one entry: on an empty database the placeholder renders notFound().
  return params.length ? params : [{ category: "__empty", slug: "__empty" }];
}

async function resolve(categorySlug: string, slug: string) {
  const { category, renamed, idx, history } = await resolveCategory(categorySlug);
  const current = category ?? renamed;
  // A product whose slug or category changed in the admin.
  const oldProductUrl = async () => {
    const to = await getProductRedirect(`/${categorySlug}/${slug}`);
    return to ? { kind: "redirect" as const, path: to } : null;
  };
  if (!current) return oldProductUrl();

  const sub = idx.bySlug.get(slug);
  if (sub && sub.parentId === current.id) {
    return category
      ? { kind: "category" as const, category: sub, path: idx.path(sub) }
      : { kind: "redirect" as const, path: idx.path(sub) };
  }
  const data = await getProductPage(current.id, slug);
  if (data && (data.product.status === "PUBLISHED" || data.product.status === "MERGED")) {
    return category
      ? { kind: "product" as const, category, data }
      : { kind: "redirect" as const, path: productPath(current.slug, slug) };
  }
  // A sub-category that was moved to another parent or renamed.
  const moved = sub ?? (history[slug] ? idx.byId.get(history[slug]) : undefined);
  if (moved) return { kind: "redirect" as const, path: idx.path(moved) };
  return oldProductUrl();
}

export async function generateMetadata({ params }: PageProps<"/[category]/[slug]">): Promise<Metadata> {
  const { category, slug } = await params;
  const r = await resolve(category, slug);
  if (!r) return { title: "Not found" };
  if (r.kind === "redirect") return {};
  if (r.kind === "category") {
    return {
      title: r.category.metaTitle ?? `${r.category.name} — compare prices in India`,
      description: r.category.metaDescription ?? r.category.intro ?? undefined,
      alternates: { canonical: r.path },
    };
  }
  const p = r.data.product;
  const price = p.lowestTotal !== null ? ` from ${formatINR(p.lowestTotal)}` : "";
  const title = p.metaTitle || `${p.name} price in India${price}`;
  const description =
    p.metaDescription ||
    p.shortDescription ||
    `Compare ${p.name} prices across ${p.offerCount} Indian shops${price}. See shipping, stock, a year of price history and similar products.`;
  // A share image chosen in the admin wins; otherwise the generated card (opengraph-image.tsx) is used.
  const image = p.ogImageUrl;
  return {
    // An admin-written meta title is used as-is (no " · PCdailydeals" suffix).
    title: p.metaTitle ? { absolute: p.metaTitle } : title,
    description,
    alternates: { canonical: p.canonicalUrl || productPath(r.category.slug, p.slug) },
    openGraph: { title, description, type: "website", url: productPath(r.category.slug, p.slug), ...(image ? { images: [{ url: image }] } : {}) },
    ...(p.noindex ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function CategoryOrProductPage({ params, searchParams }: PageProps<"/[category]/[slug]">) {
  const { category, slug } = await params;
  const r = await resolve(category, slug);
  if (!r) notFound();
  if (r.kind === "redirect") permanentRedirect(withQuery(r.path, await searchParams));

  if (r.kind === "category") {
    if (r.path !== `/${category}/${slug}`) permanentRedirect(r.path);
    return <CategoryView category={r.category} searchParams={searchParams} />;
  }

  // Duplicates merged by an admin point to the surviving product.
  const merged = r.data.product.mergedInto;
  if (r.data.product.status === "MERGED" && merged) permanentRedirect(productPath(merged.category.slug, merged.slug));

  return <ProductView category={r.category} data={r.data} />;
}
