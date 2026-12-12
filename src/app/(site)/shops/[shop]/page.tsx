import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BadgeCheck, ExternalLink, MapPin, PackageSearch, Star, Truck } from "lucide-react";
import clsx from "clsx";
import { CategoryIcon } from "@/components/brand/category-icon";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { ShopLogo } from "@/components/shop/shop-logo";
import { categoryIndex, getAllCategories, getAllSpecFields } from "@/lib/catalog/categories";
import { productPath } from "@/lib/catalog/paths";
import { getShopBySlug, getShopProducts, getShops } from "@/lib/catalog/shops";
import { formatSpec } from "@/lib/catalog/specs";
import { formatINR } from "@/lib/money";

/** Blocking: the slug decides between 200 and 404. Shop pages are prerendered. */
export const instant = false;

const PAGE_SIZE = 30;
const SORTS = [
  { value: "cheapest", label: "Best price here first" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "name", label: "Name" },
] as const;
type Sort = (typeof SORTS)[number]["value"];
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export async function generateStaticParams() {
  const shops = await getShops();
  const params = shops.map((s) => ({ shop: s.slug }));
  // Cache Components needs at least one entry: on an empty database the placeholder renders notFound().
  return params.length ? params : [{ shop: "__empty" }];
}

export async function generateMetadata({ params }: PageProps<"/shops/[shop]">): Promise<Metadata> {
  const shop = await getShopBySlug((await params).shop);
  if (!shop) return { title: "Shop not found" };
  return {
    title: `${shop.name}: prices, shipping and delivery`,
    description: shop.description ?? `Products and prices at ${shop.name}, compared with other Indian shops.`,
    alternates: { canonical: `/shops/${shop.slug}` },
  };
}

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

export default async function ShopPage({ params, searchParams }: PageProps<"/shops/[shop]">) {
  const shop = await getShopBySlug((await params).shop);
  if (!shop) notFound();

  const facts = [
    shop.defaultDeliveryDays !== null && {
      Icon: Truck,
      text: shop.defaultDeliveryDays === 0 ? "Instant delivery" : `Usually delivers in ${shop.defaultDeliveryDays}–${shop.defaultDeliveryDays + 2} days`,
    },
    shop.freeShippingFrom !== null
      ? { Icon: Truck, text: shop.freeShippingFrom === 0 ? "Free shipping" : `Free shipping from ${formatINR(shop.freeShippingFrom)}` }
      : shop.defaultShipping !== null && { Icon: Truck, text: `Shipping ${formatINR(shop.defaultShipping)}` },
    shop.digitalSellerType === "OFFICIAL" && { Icon: BadgeCheck, text: "Official store" },
    shop.digitalSellerType === "AUTHORIZED" && { Icon: BadgeCheck, text: "Authorised reseller" },
  ].filter((f): f is { Icon: typeof Truck; text: string } => Boolean(f));

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Breadcrumbs items={[{ name: "Shops", href: "/shops" }, { name: shop.name }]} />
      <header className="mt-5 flex flex-col gap-5 rounded-3xl border border-line bg-surface p-6 sm:flex-row sm:items-start">
        <ShopLogo name={shop.name} logoUrl={shop.logoUrl} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{shop.name}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-muted">
            <span>{shop.kind === "MARKETPLACE" ? "Marketplace (many sellers)" : "Online shop"}</span>
            {shop.city && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3.5" aria-hidden /> {shop.city}
              </span>
            )}
            {shop.rating !== null && (
              <span className="inline-flex items-center gap-1" title={shop.ratingSource ? `Rating source: ${shop.ratingSource}` : undefined}>
                <Star className="size-3.5 fill-current text-amber-500" aria-hidden />
                <span className="font-semibold text-fg">{shop.rating.toFixed(1)}</span>
                {shop.ratingCount > 0 && <span>from {shop.ratingCount.toLocaleString("en-IN")} ratings</span>}
                {shop.ratingSource && <span>({shop.ratingSource})</span>}
              </span>
            )}
          </p>
          {shop.description && <p className="mt-3 max-w-3xl text-fg-muted">{shop.description}</p>}
          {facts.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2">
              {facts.map((f) => (
                <li key={f.text} className="inline-flex items-center gap-1.5 rounded-lg bg-muted px-2.5 py-1 text-xs font-semibold text-fg-muted">
                  <f.Icon className="size-3.5" aria-hidden /> {f.text}
                </li>
              ))}
            </ul>
          )}
          {shop.gstin && <p className="mt-3 text-xs text-fg-muted">GSTIN {shop.gstin}</p>}
        </div>
        <a
          href={shop.websiteUrl}
          target="_blank"
          rel="nofollow noopener"
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-line px-4 text-sm font-semibold hover:bg-muted"
        >
          {host(shop.websiteUrl)} <ExternalLink className="size-3.5" aria-hidden />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      </header>

      <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-3xl bg-muted" aria-hidden />}>
        <ShopProducts shopId={shop.id} shopSlug={shop.slug} shopName={shop.name} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ShopProducts({
  shopId,
  shopSlug,
  shopName,
  searchParams,
}: {
  shopId: string;
  shopSlug: string;
  shopName: string;
  searchParams: PageProps<"/shops/[shop]">["searchParams"];
}) {
  const sp = await searchParams;
  const [rows, all, allFields] = await Promise.all([getShopProducts(shopId), getAllCategories(), getAllSpecFields()]);
  const idx = categoryIndex(all);

  const sortParam = one(sp.sort);
  const sort: Sort = SORTS.some((s) => s.value === sortParam) ? (sortParam as Sort) : "cheapest";
  const selected = idx.bySlug.get(one(sp.cat));
  const page = Math.max(1, Number.parseInt(one(sp.page), 10) || 1);
  const href = (change: { cat?: string; sort?: Sort; page?: number }) => {
    const p = new URLSearchParams();
    const cat = change.cat ?? selected?.slug ?? "";
    const s = change.sort ?? sort;
    if (cat) p.set("cat", cat);
    if (s !== "cheapest") p.set("sort", s);
    if ((change.page ?? 1) > 1) p.set("page", String(change.page));
    const qs = p.toString();
    return `/shops/${shopSlug}${qs ? `?${qs}` : ""}`;
  };

  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.product.categoryId, (counts.get(r.product.categoryId) ?? 0) + 1);
  const facets = [...counts]
    .map(([id, count]) => ({ c: idx.byId.get(id), count }))
    .filter((f): f is { c: NonNullable<typeof f.c>; count: number } => Boolean(f.c))
    .sort((a, b) => b.count - a.count);

  const inCat = selected ? new Set(idx.descendantIds(selected)) : null;
  const filtered = inCat ? rows.filter((r) => inCat.has(r.product.categoryId)) : rows;
  const sorted = [...filtered].sort((a, b) => {
    switch (sort) {
      case "price-asc":
        return a.total - b.total;
      case "price-desc":
        return b.total - a.total;
      case "name":
        return a.product.name.localeCompare(b.product.name);
      default:
        return Number(b.cheapest) - Number(a.cheapest) || Number(b.inStock) - Number(a.inStock) || a.product.name.localeCompare(b.product.name);
    }
  });
  const pages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const items = sorted.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const cheapestCount = filtered.filter((r) => r.cheapest).length;

  const chip = "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition";
  const on = "border-brand bg-brand text-white dark:text-ink";
  const off = "border-line bg-surface hover:border-brand/40 hover:bg-brand-soft";

  if (rows.length === 0) {
    return (
      <div className="mt-8 flex flex-col items-center rounded-3xl border border-dashed border-line bg-surface px-6 py-14 text-center">
        <PackageSearch className="size-10 text-fg-muted" aria-hidden />
        <h2 className="mt-3 font-semibold">No products from {shopName} yet</h2>
        <p className="mt-1 text-sm text-fg-muted">Prices appear here once the shop&apos;s product feed is imported.</p>
      </div>
    );
  }

  return (
    <section className="mt-8" aria-labelledby="shop-products">
      <h2 id="shop-products" className="text-xl font-bold tracking-tight">
        Products at {shopName}
      </h2>
      <p className="mt-1 text-sm text-fg-muted">
        {filtered.length} {filtered.length === 1 ? "product" : "products"}
        {selected ? ` in ${selected.name}` : ""} · cheapest on the site for {cheapestCount}
      </p>

      <div className="mt-4 flex flex-wrap gap-2" aria-label="Filter by category">
        <Link href={href({ cat: "" })} className={clsx(chip, !selected ? on : off)} aria-current={!selected ? "true" : undefined}>
          All <span className="tabular-nums opacity-80">{rows.length}</span>
        </Link>
        {facets.map(({ c, count }) => (
          <Link key={c.id} href={href({ cat: c.slug })} className={clsx(chip, selected?.id === c.id ? on : off)} aria-current={selected?.id === c.id ? "true" : undefined}>
            <CategoryIcon icon={c.icon} className="size-3.5" />
            {c.shortName ?? c.name} <span className="tabular-nums opacity-80">{count}</span>
          </Link>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-1 text-sm">
        <span className="mr-1 text-fg-muted">Sort:</span>
        {SORTS.map((o) => (
          <Link
            key={o.value}
            href={href({ sort: o.value })}
            aria-current={sort === o.value ? "true" : undefined}
            className={clsx("rounded-lg px-2 py-1 font-medium", sort === o.value ? "bg-muted text-fg" : "text-fg-muted hover:text-fg")}
          >
            {o.label}
          </Link>
        ))}
      </div>

      <ul className="mt-4 divide-y divide-line overflow-hidden rounded-3xl border border-line bg-surface">
        {items.map((r) => {
          const cat = idx.byId.get(r.product.categoryId);
          const chips = (cat ? idx.specFieldsFor(cat, allFields).filter((f) => f.showInCard) : [])
            .map((f) => formatSpec(f, r.product.specs[f.key]))
            .filter((v): v is string => Boolean(v))
            .slice(0, 3);
          const more = r.product.lowestTotal !== null && !r.cheapest && r.inStock ? r.total - r.product.lowestTotal : 0;
          return (
            <li key={r.offerId} className="grid gap-3 p-4 sm:grid-cols-[3.5rem_1fr_auto] sm:items-center">
              <div className="hidden size-14 place-items-center overflow-hidden rounded-xl bg-muted sm:grid">
                {r.product.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- feed images of any origin
                  <img src={r.product.imageUrl} alt="" className="max-h-full object-contain" />
                ) : (
                  <CategoryIcon icon={cat?.icon} className="size-6 text-brand/50" />
                )}
              </div>
              <div className="min-w-0">
                {r.product.brandName && <p className="text-xs font-semibold uppercase tracking-wide text-accent">{r.product.brandName}</p>}
                <Link href={productPath(r.product.categorySlug, r.product.slug)} className="line-clamp-2 font-semibold leading-snug hover:text-brand">
                  {r.product.name}
                </Link>
                {chips.length > 0 && (
                  <ul className="mt-1.5 flex flex-wrap gap-1">
                    {chips.map((c) => (
                      <li key={c} className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-fg-muted">
                        {c}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end sm:gap-1">
                <p className="text-lg font-bold tabular-nums">{formatINR(r.total)}</p>
                {!r.inStock ? (
                  <span className="text-xs font-semibold text-fg-muted">Out of stock here</span>
                ) : r.cheapest ? (
                  <span className="rounded-full bg-best px-2 py-0.5 text-[11px] font-bold text-white dark:text-ink">Cheapest here</span>
                ) : more > 0 ? (
                  <span className="text-xs text-fg-muted">
                    {formatINR(more)} more than the lowest ({r.product.offerCount} shops)
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      {pages > 1 && (
        <nav aria-label="Pagination" className="mt-8 flex flex-wrap items-center justify-center gap-1.5">
          {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
            <Link
              key={n}
              href={href({ page: n })}
              aria-current={n === current ? "page" : undefined}
              className={clsx(
                "grid h-10 min-w-10 place-items-center rounded-xl border px-3 text-sm font-semibold",
                n === current ? "border-brand bg-brand text-white dark:text-ink" : "border-line hover:bg-muted",
              )}
            >
              {n}
            </Link>
          ))}
        </nav>
      )}
      <p className="mt-4 text-xs text-fg-muted">Prices include GST and shipping at {shopName}. The shop&apos;s price at checkout applies.</p>
    </section>
  );
}
