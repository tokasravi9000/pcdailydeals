import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { CategoryView } from "@/components/listing/category-view";
import { categoryIndex, getAllCategories } from "@/lib/catalog/categories";
import { resolveCategory } from "@/lib/catalog/resolve";
import { withQuery } from "@/lib/catalog/paths";

/**
 * Blocking on purpose: the param decides between 200, 404 and a 308 canonical redirect,
 * and search engines must get those real status codes. Pages are prerendered from
 * cached data, so the block is short.
 */
export const instant = false;

/** Prerender every top-level category URL (/components, /gpu, /laptops …). */
export async function generateStaticParams() {
  const all = await getAllCategories();
  const idx = categoryIndex(all);
  const params = all.filter((c) => idx.path(c) === `/${c.slug}`).map((c) => ({ category: c.slug }));
  // Cache Components needs at least one entry: on an empty database the placeholder renders notFound().
  return params.length ? params : [{ category: "__empty" }];
}

export async function generateMetadata({ params }: PageProps<"/[category]">): Promise<Metadata> {
  const { category: slug } = await params;
  const { category, idx } = await resolveCategory(slug);
  if (!category) return { title: "Category not found" };
  return {
    title: category.metaTitle ?? `${category.name} — compare prices in India`,
    description: category.metaDescription ?? category.intro ?? `Compare ${category.name} prices across Indian shops.`,
    alternates: { canonical: idx.path(category) },
  };
}

export default async function CategoryPage({ params, searchParams }: PageProps<"/[category]">) {
  const { category: slug } = await params;
  const { category, renamed, idx } = await resolveCategory(slug);
  if (!category) {
    // A renamed category keeps its old links (filters included).
    if (renamed) permanentRedirect(withQuery(idx.path(renamed), await searchParams));
    notFound();
  }
  // Sub-categories live at /<parent>/<slug>.
  const path = idx.path(category);
  if (path !== `/${slug}`) permanentRedirect(path);
  return <CategoryView category={category} searchParams={searchParams} />;
}
