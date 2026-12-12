import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { Badge, PageHeader } from "@/components/admin/page-header";
import { cleanParams, one, Pager } from "@/components/admin/pager";
import { buttonClass } from "@/components/ui/button";
import { RelativeTime } from "@/components/ui/relative-time";
import { inputClass, selectClass } from "@/components/ui/styles";
import { requireStaff } from "@/lib/auth/session";
import { withQuery } from "@/lib/catalog/paths";
import { db } from "@/lib/db";
import { overrideActive } from "@/lib/admin/offers";
import { formatINR } from "@/lib/money";
import { STOCK_LABEL } from "./labels";

export const metadata: Metadata = { title: "Offers" };
export const instant = false;

const PER_PAGE = 30;
const STATES = {
  "": { label: "All offers", where: {} },
  hidden: { label: "Hidden", where: { hidden: true } },
  override: { label: "Price override", where: { overridePrice: { not: null } } },
  unlinked: { label: "Not linked to a product", where: { productId: null } },
  oos: { label: "Out of stock", where: { stock: "OUT_OF_STOCK" } },
} satisfies Record<string, { label: string; where: Prisma.OfferWhereInput }>;
type StateKey = keyof typeof STATES;
const SORTS = {
  changed: { label: "Price changed", orderBy: { priceChangedAt: "desc" } },
  seen: { label: "Last seen", orderBy: { lastSeenAt: "desc" } },
  "price-asc": { label: "Price: low → high", orderBy: { total: "asc" } },
  "price-desc": { label: "Price: high → low", orderBy: { total: "desc" } },
} satisfies Record<string, { label: string; orderBy: Prisma.OfferOrderByWithRelationInput }>;
type SortKey = keyof typeof SORTS;

export default async function OffersPage({ searchParams }: PageProps<"/admin/offers">) {
  await requireStaff();
  const sp = await searchParams;
  const q = one(sp.q).trim().slice(0, 100);
  const shop = one(sp.shop);
  const state: StateKey = one(sp.state) in STATES ? (one(sp.state) as StateKey) : "";
  const sort: SortKey = one(sp.sort) in SORTS ? (one(sp.sort) as SortKey) : "changed";
  const page = Math.max(1, Number.parseInt(one(sp.page), 10) || 1);

  const tokens = q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  const where: Prisma.OfferWhereInput = {
    ...STATES[state].where,
    shopId: shop || undefined,
    AND: tokens.map((t) => ({
      OR: [
        { title: { contains: t, mode: "insensitive" as const } },
        { product: { name: { contains: t, mode: "insensitive" as const } } },
        { ean: { contains: t } },
        { mpn: { contains: t, mode: "insensitive" as const } },
        { externalId: { contains: t, mode: "insensitive" as const } },
      ],
    })),
  };

  const [total, rows, shops, hiddenCount, overrideCount] = await Promise.all([
    db.offer.count({ where }),
    db.offer.findMany({
      where,
      orderBy: [SORTS[sort].orderBy, { id: "asc" }],
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      select: {
        id: true, title: true, price: true, total: true, stock: true, hidden: true, overridePrice: true, overrideUntil: true,
        lastSeenAt: true, priceChangedAt: true, matchStatus: true,
        shop: { select: { name: true } },
        product: { select: { id: true, name: true } },
      },
    }),
    db.shop.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.offer.count({ where: { hidden: true } }),
    db.offer.count({ where: { overridePrice: { not: null } } }),
  ]);
  const params = { q, shop, state, sort: sort === "changed" ? "" : sort };

  return (
    <>
      <PageHeader
        title="Offers"
        description={`Every shop listing from feeds and the product editor. ${hiddenCount} hidden · ${overrideCount} with a manual price. Open an offer to hide it or set its price.`}
      />
      <form role="search" className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto]">
        <div>
          <label htmlFor="oq" className="sr-only">Search</label>
          <input id="oq" name="q" defaultValue={q} placeholder="Offer or product name, EAN, MPN, shop ID" className={inputClass} />
        </div>
        <div>
          <label htmlFor="oshop" className="sr-only">Shop</label>
          <select id="oshop" name="shop" defaultValue={shop} className={selectClass}>
            <option value="">All shops</option>
            {shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="ostate" className="sr-only">Show</label>
          <select id="ostate" name="state" defaultValue={state} className={selectClass}>
            {Object.entries(STATES).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="osort" className="sr-only">Sort</label>
          <select id="osort" name="sort" defaultValue={sort} className={selectClass}>
            {Object.entries(SORTS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
          </select>
        </div>
        <button type="submit" className={buttonClass("secondary", "md")}>
          <Search className="size-4" aria-hidden /> Filter
        </button>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-fg-muted">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">Offer</th>
              <th scope="col" className="px-4 py-3 font-semibold">Shop</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">Price</th>
              <th scope="col" className="px-4 py-3 font-semibold">Stock</th>
              <th scope="col" className="px-4 py-3 font-semibold">State</th>
              <th scope="col" className="px-4 py-3 font-semibold">Price changed</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-fg-muted">No offers match these filters.</td></tr>
            )}
            {rows.map((o) => {
              const overrideLive = overrideActive(o);
              return (
                <tr key={o.id} className="hover:bg-muted/50">
                  <td className="max-w-md px-4 py-2">
                    <Link href={`/admin/offers/${o.id}`} className="line-clamp-2 font-medium hover:text-brand">{o.title}</Link>
                    <div className="mt-0.5 truncate text-xs text-fg-muted">
                      {o.product ? <>→ {o.product.name}</> : <span className="text-warn">Not linked ({o.matchStatus.toLowerCase().replace("_", " ")})</span>}
                    </div>
                  </td>
                  <td className="px-4 py-2 text-fg-muted">{o.shop.name}</td>
                  <td className="px-4 py-2 text-right tabular-nums">
                    {overrideLive ? (
                      <>
                        <span className="font-semibold">{formatINR(o.overridePrice!)}</span>
                        <span className="block text-xs text-fg-muted line-through">{formatINR(o.price)}</span>
                      </>
                    ) : (
                      <span className="font-semibold">{formatINR(o.price)}</span>
                    )}
                  </td>
                  <td className="px-4 py-2 text-fg-muted">{STOCK_LABEL[o.stock]}</td>
                  <td className="px-4 py-2">
                    <div className="flex flex-wrap gap-1">
                      {o.hidden && <Badge tone="danger">Hidden</Badge>}
                      {o.overridePrice !== null && <Badge tone={overrideLive ? "brand" : "muted"}>{overrideLive ? "Manual price" : "Override expired"}</Badge>}
                      {!o.hidden && o.overridePrice === null && <span className="text-xs text-fg-muted">—</span>}
                    </div>
                  </td>
                  <td className="px-4 py-2 text-xs text-fg-muted"><RelativeTime iso={o.priceChangedAt.toISOString()} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pager page={page} perPage={PER_PAGE} total={total} noun="offers" href={(p) => withQuery("/admin/offers", cleanParams({ ...params, page: p > 1 ? String(p) : "" }))} />
    </>
  );
}
