import Link from "next/link";
import { Suspense } from "react";
import { PackageSearch } from "lucide-react";
import { CategoryIcon } from "@/components/brand/category-icon";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { ProductCard } from "@/components/product/product-card";
import {
  categoryIndex,
  getAllCategories,
  getAllSpecFields,
  type CategoryRow,
} from "@/lib/catalog/categories";
import {
  PAGE_SIZE,
  SORTS,
  applyFilters,
  brandOptions,
  buildFacetDefs,
  dropPercent,
  facetCounts,
  hasFilters,
  hrefFor,
  parseFilters,
  priceBounds,
  sortProducts,
  toSearchParams,
} from "@/lib/catalog/filters";
import { getListingProducts } from "@/lib/catalog/listing";
import { categorySummary } from "@/lib/catalog/summary";
import { env } from "@/lib/env";
import { JsonLd } from "@/lib/seo/json-ld";
import { ActiveFilters } from "./active-filters";
import { FiltersDrawer, SortSelect } from "./filter-form";
import { FiltersPanel } from "./filters-panel";
import { Pagination } from "./pagination";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const FORM_ID = "filters";

/** Category page: static header (prerendered) + filtered results (per request, behind Suspense). */
export async function CategoryView({ category, searchParams }: { category: CategoryRow; searchParams: SearchParams }) {
  const all = await getAllCategories();
  const idx = categoryIndex(all);
  const products = await getListingProducts(idx.descendantIds(category));
  const children = idx.children(category.id);
  const priced = products.filter((p) => p.offerCount > 0).length;
  const crumbs = idx.chain(category).map((c) => ({ name: c.name, href: idx.path(c) }));
  const summary = categorySummary(category.name, products);
  const top = products
    .filter((p) => p.inStockCount > 0)
    .sort((a, b) => b.inStockCount - a.inStockCount || a.name.localeCompare(b.name))
    .slice(0, 10);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [{ name: "Home", href: "/" }, ...crumbs].map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: env.APP_URL + c.href })),
        }}
      />
      {top.length > 0 && (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: category.name,
            itemListElement: top.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: `${env.APP_URL}/${p.categorySlug}/${p.slug}`, name: p.name })),
          }}
        />
      )}
      <Breadcrumbs items={crumbs} />
      <header className="mt-5 flex flex-col gap-2">
        <h1 className="flex items-center gap-3 text-3xl font-bold tracking-tight sm:text-4xl">
          <span className="grid size-11 place-items-center rounded-2xl bg-brand-soft text-brand">
            <CategoryIcon icon={category.icon} className="size-6" />
          </span>
          {category.name}
        </h1>
        {category.intro && <p className="max-w-3xl text-fg-muted">{category.intro}</p>}
        <p className="text-sm text-fg-muted">
          {products.length} products · {priced} with live prices
        </p>
      </header>

      {children.length > 0 && (
        <ul className="mt-6 flex flex-wrap gap-2">
          {children.map((c) => (
            <li key={c.id}>
              <Link
                href={idx.path(c)}
                className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-sm font-semibold hover:border-brand/40 hover:bg-brand-soft"
              >
                <CategoryIcon icon={c.icon} className="size-4 text-brand" />
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Suspense fallback={<ListingSkeleton />}>
        <Results category={category} searchParams={searchParams} />
      </Suspense>

      {summary.length > 0 && (
        <section aria-labelledby="cat-summary" className="mt-14 max-w-3xl">
          <h2 id="cat-summary" className="text-lg font-semibold">{category.name}: prices at a glance</h2>
          <div className="mt-2 space-y-2 text-sm leading-6 text-fg-muted">
            {summary.map((s) => (
              <p key={s}>{s}</p>
            ))}
            <p>
              Offers are sorted by total price including shipping; <Link href="/how-we-rank" className="font-medium text-brand hover:underline">how we rank offers</Link>.
            </p>
          </div>
        </section>
      )}
    </div>
  );
}

async function Results({ category, searchParams }: { category: CategoryRow; searchParams: SearchParams }) {
  const [sp, all, allFields] = await Promise.all([searchParams, getAllCategories(), getAllSpecFields()]);
  const idx = categoryIndex(all);
  const base = idx.path(category);
  const fields = idx.specFieldsFor(category, allFields);
  const products = await getListingProducts(idx.descendantIds(category));

  const defs = buildFacetDefs(products, fields);
  const state = parseFilters(sp, defs);
  const filtered = sortProducts(applyFilters(products, state, defs), state.sort);
  const counts = facetCounts(products, state, defs);
  const brands = brandOptions(products);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const page = Math.min(state.page, pages);
  const items = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const activeCount =
    state.brands.length + Object.values(state.values).flat().length + Object.keys(state.ranges).length +
    (state.inStock ? 1 : 0) + (state.min !== undefined || state.max !== undefined ? 1 : 0);

  const cardFieldsFor = (slug: string) => {
    const c = idx.bySlug.get(slug);
    return c ? idx.specFieldsFor(c, allFields).filter((f) => f.showInCard) : [];
  };
  // Remount the form whenever the URL changes so checkboxes always match the URL.
  const formKey = toSearchParams({ ...state, page: 1 }).toString();

  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-[17rem_1fr]">
      <aside aria-label="Filters" className="lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-y-auto">
        <FiltersDrawer activeCount={activeCount}>
          <FiltersPanel
            key={formKey}
            formId={FORM_ID}
            action={base}
            defs={defs}
            state={state}
            counts={counts}
            brands={brands}
            price={priceBounds(products)}
          />
        </FiltersDrawer>
      </aside>

      <section aria-label="Products" className="min-w-0 transition-opacity [body:has(#filters[data-pending])_&]:opacity-60">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-fg-muted" aria-live="polite">
            <strong className="text-fg">{filtered.length}</strong> {filtered.length === 1 ? "product" : "products"}
            {hasFilters(state) ? " match your filters" : ""}
          </p>
          <SortSelect key={`sort-${state.sort}`} formId={FORM_ID} value={state.sort} options={SORTS} />
        </div>
        <div className="mt-3">
          <ActiveFilters base={base} state={state} defs={defs} brands={brands} />
        </div>

        {items.length ? (
          <ul className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((p) => {
              const drop = dropPercent(p);
              return (
                <li key={p.id}>
                  <ProductCard
                    product={p}
                    fields={cardFieldsFor(p.categorySlug)}
                    icon={idx.bySlug.get(p.categorySlug)?.icon ?? category.icon}
                    badge={drop >= 0.05 ? `−${Math.round(drop * 100)}% vs 30-day avg` : undefined}
                  />
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="mt-8 flex flex-col items-center rounded-3xl border border-dashed border-line bg-surface px-6 py-14 text-center">
            <PackageSearch className="size-10 text-fg-muted" aria-hidden />
            <h2 className="mt-3 font-semibold">No products match these filters</h2>
            <p className="mt-1 text-sm text-fg-muted">Try removing a filter or widening the price range.</p>
            <Link
              href={hrefFor(base, { brands: [], inStock: false, values: {}, ranges: {}, sort: state.sort, page: 1 })}
              className="mt-4 text-sm font-semibold text-brand hover:underline"
            >
              Clear all filters
            </Link>
          </div>
        )}

        <Pagination base={base} state={{ ...state, page }} pages={pages} />
      </section>
    </div>
  );
}

function ListingSkeleton() {
  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-[17rem_1fr]" aria-hidden>
      <div className="hidden h-[32rem] animate-pulse rounded-2xl bg-muted lg:block" />
      <div>
        <div className="h-10 w-full animate-pulse rounded-xl bg-muted" />
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="h-80 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      </div>
    </div>
  );
}
