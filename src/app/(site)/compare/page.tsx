import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ExternalLink, GitCompareArrows, TrendingDown, X } from "lucide-react";
import clsx from "clsx";
import { CategoryIcon } from "@/components/brand/category-icon";
import { CompareSync } from "@/components/compare/compare-ui";
import { SearchBox } from "@/components/search/search-box";
import { categoryIndex, getAllCategories, getAllSpecFields, type SpecFieldRow } from "@/lib/catalog/categories";
import { getCompareProducts, type CompareProduct } from "@/lib/catalog/compare";
import { productPath } from "@/lib/catalog/paths";
import { formatSpec } from "@/lib/catalog/specs";
import { formatINR } from "@/lib/money";

const MAX = 4;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export const metadata: Metadata = {
  title: "Compare products",
  // Any combination of products makes a URL: none of them belong in search engines.
  robots: { index: false, follow: true },
};

export default function ComparePage({ searchParams }: PageProps<"/compare">) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="flex items-center gap-3 text-2xl font-bold tracking-tight sm:text-3xl">
        <span className="grid size-10 place-items-center rounded-2xl bg-brand-soft text-brand">
          <GitCompareArrows className="size-5" aria-hidden />
        </span>
        Compare products
      </h1>
      <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-3xl bg-muted" aria-hidden />}>
        <Comparison searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

type Row = { label: string; values: (string | null)[]; differs: boolean };

async function Comparison({ searchParams }: { searchParams: PageProps<"/compare">["searchParams"] }) {
  const sp = await searchParams;
  const ids = [...new Set(one(sp.ids).split(",").map((s) => s.trim()).filter((s) => /^[a-z0-9]{8,40}$/i.test(s)))].slice(0, MAX);
  const diffOnly = one(sp.diff) === "1";
  const [products, all, allFields] = await Promise.all([ids.length ? getCompareProducts(ids) : [], getAllCategories(), getAllSpecFields()]);
  const idx = categoryIndex(all);

  const sync = <CompareSync items={products.map((p) => ({ id: p.id, name: p.name, imageUrl: p.imageUrl }))} />;

  if (products.length < 2) {
    return (
      <>
        {sync}
        <div className="mt-8 rounded-3xl border border-dashed border-line bg-surface px-6 py-12 text-center">
          <GitCompareArrows className="mx-auto size-10 text-fg-muted" aria-hidden />
          <h2 className="mt-3 font-semibold">{products.length === 1 ? "Add one more product" : "Pick 2 to 4 products"}</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-fg-muted">
            Use the compare button on any product card or product page, then open the bar at the bottom of the screen.
          </p>
          {products.length === 1 && (
            <p className="mt-3 text-sm">
              Picked:{" "}
              <Link href={productPath(products[0].category.slug, products[0].slug)} className="font-semibold text-brand hover:underline">
                {products[0].name}
              </Link>
            </p>
          )}
          <SearchBox className="mx-auto mt-6 max-w-md text-left" />
        </div>
      </>
    );
  }

  const hrefWith = (list: CompareProduct[], diff = diffOnly) => {
    const p = new URLSearchParams({ ids: list.map((x) => x.id).join(",") });
    if (diff) p.set("diff", "1");
    return `/compare?${p.toString().replace(/%2C/g, ",")}`;
  };

  // Spec fields: the union over all categories involved (own + inherited), first appearance wins.
  const fields = new Map<string, SpecFieldRow>();
  for (const p of products) {
    const cat = idx.byId.get(p.categoryId);
    if (cat) for (const f of idx.specFieldsFor(cat, allFields)) if (!fields.has(f.key)) fields.set(f.key, f);
  }
  const categories = new Set(products.map((p) => p.categoryId));

  const row = (label: string, values: (string | null)[]): Row => ({
    label,
    values,
    differs: new Set(values.map((v) => v ?? "—")).size > 1,
  });

  const groups = new Map<string, Row[]>();
  for (const f of fields.values()) {
    const values = products.map((p) => formatSpec(f, p.specs[f.key]));
    if (values.every((v) => v === null)) continue;
    const g = f.group ?? "Specifications";
    groups.set(g, [...(groups.get(g) ?? []), row(f.label, values)]);
  }

  const general = [
    row("Brand", products.map((p) => p.brand?.name ?? null)),
    row("Category", products.map((p) => idx.byId.get(p.categoryId)?.name ?? null)),
    row("Lowest ever", products.map((p) => (p.lowestEver !== null ? formatINR(p.lowestEver) : null))),
    row("Shops", products.map((p) => `${p.offerCount} (${p.inStockCount} in stock)`)),
    row("Released", products.map((p) => (p.releasedAt ? p.releasedAt.toLocaleDateString("en-IN", { month: "short", year: "numeric" }) : null))),
  ];
  const sections: [string, Row[]][] = [["Overview", general], ...groups];

  const prices = products.map((p) => p.best?.total ?? p.lowestTotal);
  const cheapest = Math.min(...prices.filter((x): x is number => x !== null));
  const cols = { gridTemplateColumns: `minmax(9rem, 1fr) repeat(${products.length}, minmax(11rem, 1.4fr))` };

  return (
    <>
      {sync}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-fg-muted">
          {products.length} products
          {categories.size > 1 && " from different categories: only the specs they share can be compared directly"}
        </p>
        <div className="flex items-center gap-1 rounded-xl border border-line bg-surface p-1 text-sm font-semibold">
          <Link href={hrefWith(products, false)} aria-current={!diffOnly ? "true" : undefined} className={clsx("rounded-lg px-3 py-1.5", !diffOnly ? "bg-muted" : "text-fg-muted hover:text-fg")}>
            All specs
          </Link>
          <Link href={hrefWith(products, true)} aria-current={diffOnly ? "true" : undefined} className={clsx("rounded-lg px-3 py-1.5", diffOnly ? "bg-muted" : "text-fg-muted hover:text-fg")}>
            Only differences
          </Link>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto rounded-3xl border border-line bg-surface">
        <div role="table" aria-label="Product comparison" className="min-w-max">
          {/* Product heads */}
          <div role="row" className="grid border-b border-line" style={cols}>
            <div role="columnheader" className="sticky left-0 z-10 bg-surface p-4 text-xs font-semibold uppercase tracking-wide text-fg-muted">
              Product
            </div>
            {products.map((p, i) => {
              const price = prices[i];
              const cat = idx.byId.get(p.categoryId);
              return (
                <div role="columnheader" key={p.id} className="relative flex flex-col gap-3 border-l border-line p-4">
                  <Link
                    href={hrefWith(products.filter((x) => x.id !== p.id))}
                    aria-label={`Remove ${p.name} from the comparison`}
                    className="absolute right-2 top-2 grid size-7 place-items-center rounded-full text-fg-muted hover:bg-muted hover:text-fg"
                  >
                    <X className="size-4" aria-hidden />
                  </Link>
                  <div className="grid h-32 place-items-center rounded-xl bg-gradient-to-br from-muted to-brand-soft">
                    {p.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- feed images of any origin
                      <img src={p.imageUrl} alt="" className="max-h-28 object-contain" />
                    ) : (
                      <CategoryIcon icon={cat?.icon} className="size-12 text-brand/40" />
                    )}
                  </div>
                  <Link href={productPath(p.category.slug, p.slug)} className="line-clamp-3 pr-4 text-sm font-semibold leading-snug hover:text-brand">
                    {p.name}
                  </Link>
                  <div className="mt-auto">
                    <p className="flex items-center gap-2 text-xl font-bold tabular-nums">
                      {price !== null ? formatINR(price) : "—"}
                      {price !== null && price === cheapest && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-best px-2 py-0.5 text-[11px] font-bold text-white dark:text-ink">
                          <TrendingDown className="size-3" aria-hidden /> Cheapest
                        </span>
                      )}
                    </p>
                    {p.best && (
                      <a
                        href={`/api/go/${p.best.id}`}
                        target="_blank"
                        rel="sponsored nofollow noopener"
                        className="mt-2 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-brand px-3 text-sm font-semibold text-white hover:bg-brand-strong dark:text-ink"
                      >
                        {p.best.shop.name} <ExternalLink className="size-3.5" aria-hidden />
                        <span className="sr-only">(opens in a new tab)</span>
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {sections.map(([title, rows]) => {
            const shown = diffOnly ? rows.filter((r) => r.differs) : rows;
            if (shown.length === 0) return null;
            return (
              <div key={title} role="rowgroup">
                <div role="row" className="sticky left-0 border-b border-line bg-muted/50 px-4 py-2">
                  <span role="cell" className="text-xs font-semibold uppercase tracking-wide text-fg-muted">{title}</span>
                </div>
                {shown.map((r) => (
                  <div role="row" key={r.label} className="grid border-b border-line last:border-b-0" style={cols}>
                    <div role="rowheader" className="sticky left-0 z-10 flex items-center gap-2 bg-surface px-4 py-2.5 text-sm text-fg-muted">
                      {r.label}
                      {r.differs && !diffOnly && <span className="size-1.5 rounded-full bg-accent" title="Values differ" aria-label="(differs)" />}
                    </div>
                    {r.values.map((v, i) => (
                      <div role="cell" key={products[i].id} className={clsx("border-l border-line px-4 py-2.5 text-sm", v ? "font-medium" : "text-fg-muted")}>
                        {v ?? "—"}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>

      <p className="mt-3 text-xs text-fg-muted">
        Prices include GST and shipping, from the cheapest in-stock offer. A dot marks specs that differ. Some shop links are affiliate links.
      </p>
    </>
  );
}
