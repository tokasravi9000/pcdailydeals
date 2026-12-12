import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PackageSearch, SearchX } from "lucide-react";
import clsx from "clsx";
import { CategoryIcon } from "@/components/brand/category-icon";
import { ProductCard } from "@/components/product/product-card";
import { SearchBox } from "@/components/search/search-box";
import { categoryIndex, getAllCategories, getAllSpecFields, getMenu } from "@/lib/catalog/categories";
import { dropPercent, PAGE_SIZE, sortProducts } from "@/lib/catalog/filters";
import { searchCatalog } from "@/lib/search/query";

type SP = Record<string, string | string[] | undefined>;

const SORTS = [
  { value: "relevance", label: "Best match" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "drop", label: "Biggest price drop" },
] as const;
type Sort = (typeof SORTS)[number]["value"];

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

function parse(sp: SP) {
  const sort = one(sp.sort);
  return {
    q: one(sp.q).trim().slice(0, 100),
    cat: one(sp.cat),
    stock: one(sp.stock) === "1",
    sort: (SORTS.some((s) => s.value === sort) ? sort : "relevance") as Sort,
    page: Math.max(1, Math.min(500, Number.parseInt(one(sp.page), 10) || 1)),
  };
}
type State = ReturnType<typeof parse>;

function href(s: State, change: Partial<State>) {
  const n = { ...s, page: 1, ...change };
  const p = new URLSearchParams({ q: n.q });
  if (n.cat) p.set("cat", n.cat);
  if (n.stock) p.set("stock", "1");
  if (n.sort !== "relevance") p.set("sort", n.sort);
  if (n.page > 1) p.set("page", String(n.page));
  return `/search?${p}`;
}

export async function generateMetadata({ searchParams }: PageProps<"/search">): Promise<Metadata> {
  const { q } = parse(await searchParams);
  return {
    title: q ? `“${q}” — search results` : "Search",
    // Result pages are endless and thin: keep them out of search engines.
    robots: { index: false, follow: true },
  };
}

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Suspense fallback={<Skeleton />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Results({ searchParams }: { searchParams: PageProps<"/search">["searchParams"] }) {
  const s = parse(await searchParams);
  const [all, allFields] = await Promise.all([getAllCategories(), getAllSpecFields()]);
  const idx = categoryIndex(all);

  const header = (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{s.q ? <>Results for “{s.q}”</> : "Search"}</h1>
      <SearchBox key={s.q} defaultValue={s.q} autoFocus={!s.q} className="mt-4 hidden md:block" />
    </div>
  );
  if (!s.q) return <>{header}<Browse /></>;

  const { hits, partial } = await searchCatalog(s.q);

  // Category facet: counted before the category filter, after the stock filter.
  const stocked = s.stock ? hits.filter((h) => h.inStockCount > 0) : hits;
  const catCounts = new Map<string, number>();
  for (const h of stocked) catCounts.set(h.categoryId, (catCounts.get(h.categoryId) ?? 0) + 1);
  const selected = s.cat ? idx.bySlug.get(s.cat) : undefined;
  const inCat = selected ? new Set(idx.descendantIds(selected)) : null;
  const filtered = inCat ? stocked.filter((h) => inCat.has(h.categoryId)) : stocked;
  const sorted = s.sort === "relevance" ? filtered : sortProducts(filtered, s.sort);
  const pages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const page = Math.min(s.page, pages);
  const items = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const inStockTotal = (inCat ? hits.filter((h) => inCat.has(h.categoryId)) : hits).filter((h) => h.inStockCount > 0).length;

  const facets = [...catCounts]
    .map(([id, count]) => ({ c: idx.byId.get(id), count }))
    .filter((f): f is { c: NonNullable<typeof f.c>; count: number } => Boolean(f.c))
    .sort((a, b) => b.count - a.count);

  const chip = "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition";
  const on = "border-brand bg-brand text-white dark:text-ink";
  const off = "border-line bg-surface hover:border-brand/40 hover:bg-brand-soft";

  return (
    <>
      {header}

      {hits.length === 0 ? (
        <div className="mt-10 flex flex-col items-center rounded-3xl border border-dashed border-line bg-surface px-6 py-14 text-center">
          <SearchX className="size-10 text-fg-muted" aria-hidden />
          <h2 className="mt-3 font-semibold">Nothing found for “{s.q}”</h2>
          <p className="mt-1 max-w-md text-sm text-fg-muted">
            Check the spelling, use fewer words, or search for the model only (for example “RTX 5070” or “990 Pro”).
          </p>
          <Browse compact />
        </div>
      ) : (
        <>
          {partial && (
            <p className="mt-5 rounded-xl border border-line bg-muted/60 px-4 py-3 text-sm text-fg-muted">
              No product matches every word of “{s.q}”. These match some of them.
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-2" aria-label="Filter by category">
            <Link href={href(s, { cat: "" })} className={clsx(chip, !selected ? on : off)} aria-current={!selected ? "true" : undefined}>
              All <span className="tabular-nums opacity-80">{stocked.length}</span>
            </Link>
            {facets.map(({ c, count }) => (
              <Link
                key={c.id}
                href={href(s, { cat: c.slug })}
                className={clsx(chip, selected?.id === c.id ? on : off)}
                aria-current={selected?.id === c.id ? "true" : undefined}
              >
                <CategoryIcon icon={c.icon} className="size-3.5" />
                {c.shortName ?? c.name} <span className="tabular-nums opacity-80">{count}</span>
              </Link>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
            <p className="text-sm text-fg-muted" aria-live="polite">
              <strong className="text-fg">{sorted.length}</strong> {sorted.length === 1 ? "product" : "products"}
              {selected ? <> in {selected.name}</> : null}
            </p>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Link
                href={href(s, { stock: !s.stock })}
                className={clsx(chip, "py-1", s.stock ? on : off)}
                aria-pressed={s.stock}
                role="button"
              >
                In stock only <span className="tabular-nums opacity-80">{inStockTotal}</span>
              </Link>
              <span className="ml-2 text-fg-muted">Sort:</span>
              {SORTS.map((o) => (
                <Link
                  key={o.value}
                  href={href(s, { sort: o.value })}
                  aria-current={s.sort === o.value ? "true" : undefined}
                  className={clsx("rounded-lg px-2 py-1 font-medium", s.sort === o.value ? "bg-muted text-fg" : "text-fg-muted hover:text-fg")}
                >
                  {o.label}
                </Link>
              ))}
            </div>
          </div>

          {items.length ? (
            <ul className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {items.map((p) => {
                const cat = idx.byId.get(p.categoryId);
                const drop = dropPercent(p);
                return (
                  <li key={p.id}>
                    <ProductCard
                      product={p}
                      fields={cat ? idx.specFieldsFor(cat, allFields).filter((f) => f.showInCard) : []}
                      icon={cat?.icon ?? null}
                      badge={drop >= 0.05 ? `−${Math.round(drop * 100)}% vs 30-day avg` : undefined}
                    />
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="mt-8 flex flex-col items-center rounded-3xl border border-dashed border-line bg-surface px-6 py-12 text-center">
              <PackageSearch className="size-10 text-fg-muted" aria-hidden />
              <h2 className="mt-3 font-semibold">No products left with these filters</h2>
              <Link href={href(s, { cat: "", stock: false })} className="mt-3 text-sm font-semibold text-brand hover:underline">
                Show all {hits.length} results
              </Link>
            </div>
          )}

          {pages > 1 && (
            <nav aria-label="Pagination" className="mt-10 flex items-center justify-center gap-1.5">
              {Array.from({ length: pages }, (_, i) => i + 1)
                .filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1)
                .map((n, i, arr) => (
                  <span key={n} className="flex items-center gap-1.5">
                    {i > 0 && n - arr[i - 1] > 1 && <span className="px-1 text-fg-muted">…</span>}
                    <Link
                      href={href(s, { page: n })}
                      aria-current={n === page ? "page" : undefined}
                      className={clsx(
                        "grid h-10 min-w-10 place-items-center rounded-xl border px-3 text-sm font-semibold",
                        n === page ? "border-brand bg-brand text-white dark:text-ink" : "border-line hover:bg-muted",
                      )}
                    >
                      {n}
                    </Link>
                  </span>
                ))}
            </nav>
          )}
        </>
      )}
    </>
  );
}

/** Category shortcuts when there is no query or nothing was found. */
async function Browse({ compact }: { compact?: boolean }) {
  const tree = await getMenu();
  const cats = tree.flatMap((g) => g.children);
  return (
    <div className={compact ? "mt-6" : "mt-10"}>
      {!compact && <h2 className="text-sm font-semibold uppercase tracking-wide text-fg-muted">Or browse a category</h2>}
      <ul className={clsx("mt-3 flex flex-wrap gap-2", compact && "justify-center")}>
        {cats.map((c) => (
          <li key={c.id}>
            <Link href={c.path} className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-sm font-semibold hover:border-brand/40 hover:bg-brand-soft">
              <CategoryIcon icon={c.icon} className="size-4 text-brand" />
              {c.name}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Skeleton() {
  return (
    <div aria-hidden>
      <div className="h-9 w-72 animate-pulse rounded-lg bg-muted" />
      <div className="mt-4 h-10 max-w-2xl animate-pulse rounded-xl bg-muted" />
      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="h-80 animate-pulse rounded-2xl bg-muted" />
        ))}
      </div>
    </div>
  );
}
