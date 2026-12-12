import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Info, Percent, TrendingDown } from "lucide-react";
import clsx from "clsx";
import { CategoryIcon } from "@/components/brand/category-icon";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { ProductCard } from "@/components/product/product-card";
import { categoryIndex, getAllCategories, getAllSpecFields } from "@/lib/catalog/categories";
import { DEAL_RULES } from "@/lib/deals/compute";
import { getDeals } from "@/lib/deals/queries";
import { formatINR } from "@/lib/money";

export const metadata: Metadata = {
  title: "Today's price drops on PC parts and laptops",
  description: "Real price drops from Indian shops in the last 24 hours and 7 days, checked against each product's 30-day price history.",
  alternates: { canonical: "/deals" },
};

const PERIODS = [
  { value: "day", label: "Last 24 hours", period: "DAY" },
  { value: "week", label: "Last 7 days", period: "WEEK" },
] as const;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function DealsPage({ searchParams }: PageProps<"/deals">) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Breadcrumbs items={[{ name: "Deals", href: "/deals" }]} />
      <header className="mt-5 max-w-3xl">
        <h1 className="flex items-center gap-3 text-3xl font-bold tracking-tight sm:text-4xl">
          <span className="grid size-11 place-items-center rounded-2xl bg-deal/15 text-deal">
            <Percent className="size-6" aria-hidden />
          </span>
          Price drops
        </h1>
        <p className="mt-3 text-fg-muted">
          Products that got cheaper, sorted by the size of the drop. Only real drops: the new price must also be below the product&apos;s
          30-day average, so a price that just returns to normal after going up doesn&apos;t count.
        </p>
      </header>
      <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-3xl bg-muted" aria-hidden />}>
        <Deals searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Deals({ searchParams }: { searchParams: PageProps<"/deals">["searchParams"] }) {
  const sp = await searchParams;
  const current = PERIODS.find((p) => p.value === one(sp.period)) ?? PERIODS[0];
  const [{ day, deals }, all, allFields] = await Promise.all([getDeals(current.period), getAllCategories(), getAllSpecFields()]);
  const idx = categoryIndex(all);
  const selected = idx.bySlug.get(one(sp.cat));
  const inCat = selected ? new Set(idx.descendantIds(selected)) : null;
  const shown = inCat ? deals.filter((d) => inCat.has(d.categoryId)) : deals;

  const counts = new Map<string, number>();
  for (const d of deals) counts.set(d.categoryId, (counts.get(d.categoryId) ?? 0) + 1);
  const facets = [...counts]
    .map(([id, count]) => ({ c: idx.byId.get(id), count }))
    .filter((f): f is { c: NonNullable<typeof f.c>; count: number } => Boolean(f.c))
    .sort((a, b) => b.count - a.count);

  const href = (period: string, cat?: string) => {
    const p = new URLSearchParams();
    if (period !== "day") p.set("period", period);
    if (cat) p.set("cat", cat);
    const qs = p.toString();
    return `/deals${qs ? `?${qs}` : ""}`;
  };
  const chip = "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition";
  const on = "border-brand bg-brand text-white dark:text-ink";
  const off = "border-line bg-surface hover:border-brand/40 hover:bg-brand-soft";

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-xl border border-line bg-surface p-1 text-sm font-semibold" role="tablist" aria-label="Period">
          {PERIODS.map((p) => (
            <Link
              key={p.value}
              href={href(p.value, selected?.slug)}
              role="tab"
              aria-selected={p.value === current.value}
              className={clsx("rounded-lg px-3 py-1.5", p.value === current.value ? "bg-muted" : "text-fg-muted hover:text-fg")}
            >
              {p.label}
            </Link>
          ))}
        </div>
        {day && (
          <p className="text-xs text-fg-muted">
            List of {day.toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "UTC" })}, prices as of now.
          </p>
        )}
      </div>

      {facets.length > 1 && (
        <div className="mt-4 flex flex-wrap gap-2" aria-label="Filter by category">
          <Link href={href(current.value)} className={clsx(chip, !selected ? on : off)} aria-current={!selected ? "true" : undefined}>
            All <span className="tabular-nums opacity-80">{deals.length}</span>
          </Link>
          {facets.map(({ c, count }) => (
            <Link key={c.id} href={href(current.value, c.slug)} className={clsx(chip, selected?.id === c.id ? on : off)} aria-current={selected?.id === c.id ? "true" : undefined}>
              <CategoryIcon icon={c.icon} className="size-3.5" />
              {c.shortName ?? c.name} <span className="tabular-nums opacity-80">{count}</span>
            </Link>
          ))}
        </div>
      )}

      {shown.length ? (
        <ul className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {shown.map((d) => {
            const cat = idx.byId.get(d.categoryId);
            return (
              <li key={d.id} className="flex flex-col">
                <ProductCard
                  product={d}
                  fields={cat ? idx.specFieldsFor(cat, allFields).filter((f) => f.showInCard) : []}
                  icon={cat?.icon ?? null}
                  badge={`−${Math.round(d.dropPercent * 100)}%`}
                />
                <p className="mt-1.5 px-1 text-xs text-fg-muted">
                  was <span className="line-through">{formatINR(d.referencePrice)}</span>{" "}
                  {current.period === "DAY" ? "yesterday" : "a week ago"} · {formatINR(d.referencePrice - d.lowestTotal!)} less
                </p>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="mt-8 flex flex-col items-center rounded-3xl border border-dashed border-line bg-surface px-6 py-14 text-center">
          <TrendingDown className="size-10 text-fg-muted" aria-hidden />
          <h2 className="mt-3 font-semibold">No real price drops {current.period === "DAY" ? "in the last 24 hours" : "this week"}{selected ? ` in ${selected.name}` : ""}</h2>
          <p className="mt-1 max-w-md text-sm text-fg-muted">
            {current.period === "DAY" ? (
              <>
                Try the <Link href={href("week")} className="font-semibold text-brand hover:underline">last 7 days</Link>, or set a price alert on a product you want.
              </>
            ) : (
              "Set a price alert on a product you want, and we'll e-mail you when it gets cheaper."
            )}
          </p>
        </div>
      )}

      <p className="mt-8 flex gap-1.5 text-xs leading-5 text-fg-muted">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        A deal is at least {Math.round(DEAL_RULES.minDrop * 100)}% and {formatINR(DEAL_RULES.minDropPaise)} cheaper than the lowest in-stock price
        {" "}{current.period === "DAY" ? "yesterday" : "7 days ago"}, and below the 30-day average. Prices include GST and shipping. Shops don&apos;t pay to be listed here.
      </p>
    </>
  );
}
