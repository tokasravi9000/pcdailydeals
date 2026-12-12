import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, Loader2, Package, RefreshCw, Search, Trash2 } from "lucide-react";
import { ActButton } from "@/components/admin/act-button";
import { Badge, PageHeader } from "@/components/admin/page-header";
import { buttonClass } from "@/components/ui/button";
import { RelativeTime } from "@/components/ui/relative-time";
import { inputClass } from "@/components/ui/styles";
import type { StockStatus } from "@/generated/prisma/client";
import { requireAdmin } from "@/lib/auth/session";
import { parseCrawlerConfig } from "@/lib/crawler/config";
import { LINKS_ADAPTER } from "@/lib/crawler/links";
import { urlsChangedAt } from "@/lib/crawler/shop-pages";
import { db } from "@/lib/db";
import { urlKey, type RowError } from "@/lib/feeds/normalize";
import { feedQueue } from "@/lib/feeds/queue";
import { formatINR } from "@/lib/money";
import { imageUrl } from "@/lib/products/images";
import { AutoRefresh } from "../sources/forms";
import { checkAllAction, checkProductAction, removeShopPageAction } from "./actions";
import { AddShopPageForm, ScheduleForm } from "./forms";

export const metadata: Metadata = { title: "Shop pages" };
export const instant = false;

const STOCK: Record<StockStatus, { label: string; tone: "best" | "warn" | "danger" | "muted" }> = {
  IN_STOCK: { label: "In stock", tone: "best" },
  LOW_STOCK: { label: "Low stock", tone: "warn" },
  PREORDER: { label: "Pre-order", tone: "warn" },
  OUT_OF_STOCK: { label: "Out of stock", tone: "danger" },
  UNKNOWN: { label: "Stock unknown", tone: "muted" },
};

const hostOf = (u: string) => {
  try {
    return new URL(u).host;
  } catch {
    return "";
  }
};

export default async function ShopPagesPage({ searchParams }: PageProps<"/admin/shop-pages">) {
  await requireAdmin();
  const sp = await searchParams;
  const productId = typeof sp.product === "string" ? sp.product : "";
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";

  const [links, total, shops, policies, sources] = await Promise.all([
    db.productShopLink.findMany({
      where: productId ? { productId } : q ? { product: { name: { contains: q, mode: "insensitive" } } } : {},
      include: {
        product: { select: { id: true, name: true, lowestTotal: true, images: { orderBy: { sortOrder: "asc" }, take: 1, select: { key: true } } } },
        shop: { select: { name: true } },
      },
      orderBy: [{ product: { name: "asc" } }, { shop: { name: "asc" } }],
    }),
    db.productShopLink.count(),
    db.shop.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, websiteUrl: true } }),
    db.domainPolicy.findMany({ select: { domain: true, crawlAllowed: true } }),
    db.source.findMany({
      where: { type: "CRAWLER", adapter: LINKS_ADAPTER },
      select: { id: true, shopId: true, schedule: true, config: true, runs: { orderBy: { startedAt: "desc" }, take: 1 } },
    }),
  ]);
  const offers = await db.offer.findMany({
    where: { sourceId: { in: sources.map((s) => s.id) }, externalId: { in: links.map((l) => l.urlKey) } },
    select: { sourceId: true, externalId: true, total: true, shipping: true, stock: true, lastSeenAt: true, priceChangedAt: true },
  });

  const allowed = new Set(policies.filter((p) => p.crawlAllowed).map((p) => p.domain));
  const sourceByShop = new Map(sources.map((s) => [s.shopId!, s]));
  const offerOf = new Map(offers.map((o) => [`${o.sourceId} ${o.externalId}`, o]));
  const active = sources.filter((s) => s.runs[0] && (s.runs[0].status === "QUEUED" || s.runs[0].status === "RUNNING"));
  const activeShops = new Set(active.map((s) => s.shopId));

  /** Last run's problem for a page (only while the list is the one that run used). */
  const problemOf = (shopId: string, key: string): string | null => {
    const s = sourceByShop.get(shopId);
    const run = s?.runs[0];
    const changed = s ? urlsChangedAt(s.config) : null;
    if (!s || !run || run.status === "QUEUED" || run.status === "RUNNING" || (changed && changed > run.startedAt)) return null;
    const urls = parseCrawlerConfig(s.config).urls;
    const errs = (Array.isArray(run.errors) ? run.errors : []) as RowError[];
    const e = errs.find((x) => x.field !== "duplicate" && urls[x.row - 1] && urlKey(urls[x.row - 1]) === key);
    return e ? e.message : null;
  };

  type Row = (typeof links)[number];
  const groups = new Map<string, { product: Row["product"]; rows: Row[] }>();
  for (const l of links) {
    const g = groups.get(l.productId) ?? { product: l.product, rows: [] };
    g.rows.push(l);
    groups.set(l.productId, g);
  }
  const filterProduct = productId ? links[0]?.product ?? (await db.product.findUnique({ where: { id: productId }, select: { id: true, name: true } })) : null;
  const shopOptions = shops.map((s) => {
    const host = hostOf(s.websiteUrl);
    return { value: s.id, label: s.name, host, allowed: !host || allowed.has(host) || allowed.has(`www.${host}`) || allowed.has(host.replace(/^www\./, "")) };
  });
  const runningPages = active.reduce((n, s) => n + (s.runs[0]?.rowsRead ?? 0), 0);

  return (
    <>
      <AutoRefresh active={active.length > 0} />
      <PageHeader
        title="Shop pages"
        description="Link each product to its page at every shop, then check all prices in one go. Linked pages go straight onto their product: no matching needed."
        actions={
          total > 0 ? (
            <ActButton action={checkAllAction} className={buttonClass("primary", "md")}>
              <RefreshCw className="size-4" aria-hidden /> Check all prices
            </ActButton>
          ) : null
        }
      />

      {active.length > 0 && (
        <p role="status" className="mb-6 flex items-center gap-2 rounded-xl border border-brand/30 bg-brand-soft/40 px-4 py-3 text-sm">
          <Loader2 className="size-4 animate-spin text-brand" aria-hidden />
          Checking prices at {active.length} shop{active.length === 1 ? "" : "s"}… {runningPages} page{runningPages === 1 ? "" : "s"} read so far. Pages of one shop are read about 10 seconds apart; this page updates by itself.
          {feedQueue() && " Runs in the worker (npm run worker)."}
        </p>
      )}

      <div className="mb-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-labelledby="add-title" className="rounded-2xl border border-line bg-surface p-6">
          <h2 id="add-title" className="mb-4 text-lg font-semibold">Add a shop page</h2>
          <AddShopPageForm key={filterProduct?.id ?? "any"} shops={shopOptions} initialProduct={filterProduct ? { id: filterProduct.id, name: filterProduct.name } : null} />
        </section>
        <aside className="space-y-4 rounded-2xl border border-line bg-surface p-6 text-sm">
          <h2 className="text-lg font-semibold">How it works</h2>
          <ol className="list-decimal space-y-1.5 pl-5 text-fg-muted">
            <li>Choose the product, the shop and paste the product&apos;s page at that shop.</li>
            <li>Repeat for the other shops (the product stays chosen).</li>
            <li>Press <strong className="text-fg">Check all prices</strong>, or <strong className="text-fg">Check now</strong> on one product.</li>
          </ol>
          <p className="text-xs text-fg-muted">
            The shop&apos;s website must be allowed in <Link href="/admin/crawler?tab=domains" className="font-medium text-brand hover:underline">Crawler → 1. Allow domain</Link>. robots.txt and the speed limit apply as for every crawler.
          </p>
          <div className="border-t border-line pt-4">
            <ScheduleForm value={sources.find((s) => s.schedule)?.schedule ?? ""} />
          </div>
        </aside>
      </div>

      <section aria-labelledby="list-title">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 id="list-title" className="text-lg font-semibold">
            {filterProduct ? <>Pages of {filterProduct.name}</> : <>Products ({groups.size})</>}
          </h2>
          {filterProduct ? (
            <Link href="/admin/shop-pages" className="text-sm font-medium text-brand hover:underline">Show all products</Link>
          ) : (
            <form className="relative w-full sm:w-72" role="search">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-muted" aria-hidden />
              <label htmlFor="sp-q" className="sr-only">Search products</label>
              <input id="sp-q" name="q" type="search" defaultValue={q} placeholder="Search products…" className={`${inputClass} !pl-9`} />
            </form>
          )}
        </div>

        {groups.size === 0 ? (
          <p className="rounded-2xl border border-dashed border-line bg-surface px-6 py-10 text-center text-sm text-fg-muted">
            {total === 0 ? "No shop pages yet. Add the first one above." : q ? `No product matches “${q}”.` : "This product has no shop pages yet. Add one above."}
          </p>
        ) : (
          <ul className="space-y-4">
            {[...groups.values()].map(({ product, rows }) => {
              const busy = rows.some((r) => activeShops.has(r.shopId));
              return (
                <li key={product.id} className="rounded-2xl border border-line bg-surface">
                  <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
                    {product.images[0] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={imageUrl(product.images[0].key, "thumb")} alt="" className="size-10 rounded-lg border border-line bg-white object-contain" />
                    ) : (
                      <span className="grid size-10 place-items-center rounded-lg bg-muted"><Package className="size-5 text-fg-muted" aria-hidden /></span>
                    )}
                    <div className="min-w-0 flex-1">
                      <Link href={`/admin/products/${product.id}/edit`} className="font-semibold hover:text-brand hover:underline">{product.name}</Link>
                      <p className="text-xs text-fg-muted">
                        {rows.length} shop{rows.length === 1 ? "" : "s"} · lowest on the site: {product.lowestTotal !== null ? formatINR(product.lowestTotal) : "—"}
                      </p>
                    </div>
                    {!filterProduct && (
                      <Link href={`/admin/shop-pages?product=${product.id}`} className={buttonClass("ghost", "sm")}>Add shop</Link>
                    )}
                    <ActButton action={checkProductAction.bind(null, product.id)} className={buttonClass("secondary", "sm")}>
                      {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <RefreshCw className="size-3.5" aria-hidden />} {busy ? "Checking…" : "Check now"}
                    </ActButton>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[760px] text-sm">
                      <thead className="text-left text-xs uppercase tracking-wide text-fg-muted">
                        <tr>
                          <th scope="col" className="px-5 py-2 font-semibold">Shop</th>
                          <th scope="col" className="py-2 pr-4 text-right font-semibold">Price</th>
                          <th scope="col" className="py-2 pr-4 font-semibold">Stock</th>
                          <th scope="col" className="py-2 pr-4 font-semibold">Last checked</th>
                          <th scope="col" className="py-2 pr-5"><span className="sr-only">Actions</span></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {rows.map((l) => {
                          const host = hostOf(l.url);
                          const source = sourceByShop.get(l.shopId);
                          const offer = source ? offerOf.get(`${source.id} ${l.urlKey}`) : undefined;
                          const notAllowed = !allowed.has(host);
                          const checking = activeShops.has(l.shopId);
                          const problem = problemOf(l.shopId, l.urlKey);
                          return (
                            <tr key={l.id} className="align-top">
                              <td className="max-w-sm px-5 py-3">
                                <span className="font-medium">{l.shop.name}</span>
                                <a href={l.url} target="_blank" rel="noopener noreferrer" className="mt-0.5 flex items-center gap-1 truncate text-xs text-fg-muted hover:text-fg" title={l.url}>
                                  <span className="truncate">{l.url.replace(/^https?:\/\//, "")}</span> <ExternalLink className="size-3 shrink-0" aria-hidden />
                                </a>
                                {notAllowed && (
                                  <p className="mt-1 text-xs font-medium text-danger">
                                    {host} is not allowed. <Link href="/admin/crawler?tab=domains" className="underline">Allow it</Link>
                                  </p>
                                )}
                                {problem && !notAllowed && <p className="mt-1 text-xs font-medium text-danger">Last check: {problem}</p>}
                              </td>
                              <td className="py-3 pr-4 text-right">
                                {offer ? (
                                  <>
                                    <span className="font-semibold tabular-nums">{formatINR(offer.total)}</span>
                                    <span className="block text-xs text-fg-muted">{offer.shipping === null ? "shipping: shop default" : offer.shipping === 0 ? "free shipping" : `incl. ${formatINR(offer.shipping)} shipping`}</span>
                                  </>
                                ) : (
                                  <span className="text-fg-muted">—</span>
                                )}
                              </td>
                              <td className="py-3 pr-4">{offer ? <Badge tone={STOCK[offer.stock].tone}>{STOCK[offer.stock].label}</Badge> : null}</td>
                              <td className="py-3 pr-4 text-xs text-fg-muted">
                                {checking ? (
                                  <span className="inline-flex items-center gap-1 text-brand"><Loader2 className="size-3.5 animate-spin" aria-hidden /> Checking…</span>
                                ) : offer ? (
                                  <>
                                    <RelativeTime iso={offer.lastSeenAt.toISOString()} />
                                    <span className="block">price since <RelativeTime iso={offer.priceChangedAt.toISOString()} /></span>
                                  </>
                                ) : (
                                  "Not checked yet"
                                )}
                              </td>
                              <td className="py-3 pr-5 text-right">
                                <ActButton
                                  action={removeShopPageAction.bind(null, l.id)}
                                  confirm={`Remove the ${l.shop.name} page from ${product.name}? Its price stops showing on the product.`}
                                  className="rounded-md p-1.5 text-fg-muted hover:bg-danger-soft hover:text-danger"
                                  title="Remove this shop page"
                                >
                                  <Trash2 className="size-4" aria-hidden />
                                  <span className="sr-only">Remove the {l.shop.name} page</span>
                                </ActButton>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
