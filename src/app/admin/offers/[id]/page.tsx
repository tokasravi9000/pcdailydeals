import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Undo2, X } from "lucide-react";
import { ActButton } from "@/components/admin/act-button";
import { Badge, PageHeader } from "@/components/admin/page-header";
import { buttonClass } from "@/components/ui/button";
import { RelativeTime } from "@/components/ui/relative-time";
import { requireStaff } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { daysAgo, overrideActive } from "@/lib/admin/offers";
import { formatINR } from "@/lib/money";
import { requeueAction } from "../../matching/actions";
import { clearOverrideAction } from "../actions";
import { OverrideForm, VisibilityForm } from "../forms";
import { MATCH_LABEL, STOCK_LABEL } from "../labels";

export const metadata: Metadata = { title: "Offer" };
export const instant = false;

const istDate = (d: Date) => new Date(d.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);

export default async function OfferPage({ params }: PageProps<"/admin/offers/[id]">) {
  const user = await requireStaff();
  const { id } = await params;
  const [offer, clicks30] = await Promise.all([
    db.offer.findUnique({
      where: { id },
      include: {
        shop: { select: { id: true, name: true } },
        source: { select: { id: true, name: true, adapter: true } },
        product: { select: { id: true, name: true } },
        priceChanges: { orderBy: { recordedAt: "desc" }, take: 30 },
      },
    }),
    db.click.count({ where: { offerId: id, isBot: false, createdAt: { gte: daysAgo(30) } } }),
  ]);
  if (!offer) notFound();
  const overrideLive = overrideActive(offer);
  const isAdmin = user.role === "ADMIN";

  const facts: [string, React.ReactNode][] = [
    ["Feed price", formatINR(offer.price)],
    ["Shipping", offer.shipping === null ? "Not in feed (shop default used)" : offer.shipping === 0 ? "Free" : formatINR(offer.shipping)],
    ["Total used for sorting", formatINR(overrideLive ? offer.overridePrice! + (offer.shipping ?? offer.total - offer.price) : offer.total)],
    ["Stock", STOCK_LABEL[offer.stock]],
    ["Condition", offer.condition.toLowerCase()],
    ["Seller", offer.sellerName ?? "—"],
    ["EAN", offer.ean ?? "—"],
    ["MPN", offer.mpn ?? "—"],
    ["Shop product ID", offer.externalId],
    ["Brand in feed", offer.brandRaw ?? "—"],
    ["Feed category", offer.categoryRaw ?? "—"],
    ["First seen", <RelativeTime key="f" iso={offer.firstSeenAt.toISOString()} />],
    ["Last seen in feed", <RelativeTime key="l" iso={offer.lastSeenAt.toISOString()} />],
    ["Clicks (30 days)", clicks30.toLocaleString("en-IN")],
  ];

  return (
    <>
      <PageHeader
        title={offer.title}
        description={
          <>
            {offer.shop.name} ·{" "}
            {isAdmin ? <Link href={`/admin/sources/${offer.source.id}`} className="hover:text-brand">{offer.source.name}</Link> : offer.source.name}
            {" · "}
            <a href={offer.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 hover:text-brand">
              open at the shop <ExternalLink className="size-3" aria-hidden />
            </a>
          </>
        }
        back={{ href: "/admin/offers", label: "Offers" }}
      />
      <div className="mb-6 flex flex-wrap gap-2">
        {offer.hidden && <Badge tone="danger">Hidden: {offer.hiddenReason ?? "no reason given"}</Badge>}
        {overrideLive && <Badge tone="brand">Manual price {formatINR(offer.overridePrice!)}{offer.overrideUntil ? ` until ${istDate(offer.overrideUntil)}` : ""}</Badge>}
        {offer.overridePrice !== null && !overrideLive && <Badge>Manual price expired</Badge>}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-labelledby="facts" className="rounded-2xl border border-line bg-surface p-6">
          <h2 id="facts" className="mb-4 text-lg font-semibold">Details</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            {facts.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-fg-muted">{k}</dt>
                <dd className="min-w-0 break-words font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        <div className="grid content-start gap-6">
          <section aria-labelledby="match" className="rounded-2xl border border-line bg-surface p-6">
            <h2 id="match" className="mb-2 text-lg font-semibold">Product</h2>
            {offer.product ? (
              <p className="text-sm">
                <Link href={`/admin/products/${offer.product.id}/edit`} className="font-semibold hover:text-brand">{offer.product.name}</Link>
              </p>
            ) : (
              <p className="text-sm text-warn">Not linked to a product — it does not show on the site.</p>
            )}
            <p className="mt-1 text-xs text-fg-muted">
              {MATCH_LABEL[offer.matchStatus]}
              {offer.matchMethod && ` · by ${offer.matchMethod.toLowerCase()}`}
              {offer.matchConfidence !== null && ` · ${Math.round(offer.matchConfidence * 100)} %`}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {offer.product && offer.source.adapter !== "manual" && (
                <ActButton action={requeueAction.bind(null, offer.id, true)} confirm="Unlink this offer from its product and run the matcher again (this product won't be suggested again)?" className={buttonClass("secondary", "sm")}>
                  <Undo2 className="size-4" aria-hidden /> Wrong product — re-match
                </ActButton>
              )}
              {!offer.product && (
                <Link href={`/admin/matching?q=${encodeURIComponent(offer.externalId)}${offer.matchStatus === "REJECTED" ? "&tab=ignored" : offer.matchStatus === "PENDING_REVIEW" ? "" : "&tab=none"}`} className={buttonClass("secondary", "sm")}>
                  Open in the matching queue
                </Link>
              )}
            </div>
          </section>

          <section aria-labelledby="vis" className="rounded-2xl border border-line bg-surface p-6">
            <h2 id="vis" className="mb-4 text-lg font-semibold">Visibility</h2>
            <VisibilityForm offerId={offer.id} hidden={offer.hidden} reason={offer.hiddenReason ?? ""} />
          </section>

          <section aria-labelledby="ovr" className="rounded-2xl border border-line bg-surface p-6">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 id="ovr" className="text-lg font-semibold">Manual price</h2>
                <p className="mt-1 text-sm text-fg-muted">Overrides the feed price on the site, e.g. when a feed lags behind a sale. Feed imports don&apos;t change it.</p>
              </div>
              {offer.overridePrice !== null && (
                <ActButton action={clearOverrideAction.bind(null, offer.id)} className={buttonClass("ghost", "sm", "text-danger")}>
                  <X className="size-4" aria-hidden /> Clear
                </ActButton>
              )}
            </div>
            <OverrideForm
              offerId={offer.id}
              price={offer.overridePrice !== null ? String(offer.overridePrice / 100) : ""}
              until={offer.overrideUntil ? istDate(offer.overrideUntil) : ""}
            />
          </section>
        </div>
      </div>

      <section aria-labelledby="hist" className="mt-6 rounded-2xl border border-line bg-surface p-6">
        <h2 id="hist" className="mb-4 text-lg font-semibold">Price changes from the feed</h2>
        {offer.priceChanges.length === 0 ? (
          <p className="text-sm text-fg-muted">None recorded.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-fg-muted">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-semibold">When</th>
                  <th scope="col" className="py-2 pr-4 text-right font-semibold">Price</th>
                  <th scope="col" className="py-2 pr-4 text-right font-semibold">Shipping</th>
                  <th scope="col" className="py-2 pr-4 text-right font-semibold">Total</th>
                  <th scope="col" className="py-2 font-semibold">Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {offer.priceChanges.map((c) => (
                  <tr key={String(c.id)}>
                    <td className="py-1.5 pr-4"><RelativeTime iso={c.recordedAt.toISOString()} /></td>
                    <td className="py-1.5 pr-4 text-right tabular-nums">{formatINR(c.price)}</td>
                    <td className="py-1.5 pr-4 text-right tabular-nums">{c.shipping === null ? "—" : formatINR(c.shipping)}</td>
                    <td className="py-1.5 pr-4 text-right font-medium tabular-nums">{formatINR(c.total)}</td>
                    <td className="py-1.5">{STOCK_LABEL[c.stock]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
