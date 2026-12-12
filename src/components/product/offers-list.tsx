import { BadgeCheck, ExternalLink, ShieldAlert, ShieldCheck, Star, Truck, Zap } from "lucide-react";
import Link from "next/link";
import { ShopLogo } from "@/components/shop/shop-logo";
import clsx from "clsx";
import { RelativeTime } from "@/components/ui/relative-time";
import type { OfferRow } from "@/lib/catalog/product";
import { formatINR } from "@/lib/money";

const STOCK = {
  IN_STOCK: { label: "In stock", cls: "text-best" },
  LOW_STOCK: { label: "Only a few left", cls: "text-warn" },
  OUT_OF_STOCK: { label: "Out of stock", cls: "text-fg-muted" },
  PREORDER: { label: "Pre-order", cls: "text-brand" },
  UNKNOWN: { label: "Check availability", cls: "text-fg-muted" },
} as const;

const SELLER = {
  OFFICIAL: { label: "Official store", Icon: BadgeCheck, cls: "bg-best-soft text-best" },
  AUTHORIZED: { label: "Authorised reseller", Icon: ShieldCheck, cls: "bg-brand-soft text-brand-strong" },
  MARKETPLACE: { label: "Marketplace seller", Icon: ShieldAlert, cls: "bg-warn-soft text-warn" },
} as const;

function delivery(o: OfferRow, isDigital: boolean) {
  if (isDigital && o.deliveryDays === 0) return { Icon: Zap, text: "Instant delivery by e-mail" };
  if (o.deliveryDays === null) return { Icon: Truck, text: "Delivery time: see shop" };
  if (o.deliveryDays <= 1) return { Icon: Truck, text: "Delivery in 1 day" };
  return { Icon: Truck, text: `Delivery in ${o.deliveryDays}–${o.deliveryDays + 2} days` };
}

export function OffersList({ offers, isDigital }: { offers: OfferRow[]; isDigital: boolean }) {
  if (!offers.length) {
    return <p className="rounded-2xl border border-line bg-surface p-6 text-sm text-fg-muted">No shop offers right now.</p>;
  }
  const best = offers.find((o) => o.stock !== "OUT_OF_STOCK");

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="hidden grid-cols-[2fr_1.3fr_1.5fr_auto] gap-4 border-b border-line bg-muted/60 px-5 py-2.5 text-xs font-semibold uppercase tracking-wide text-fg-muted md:grid">
        <span>Shop</span>
        <span>Price</span>
        <span>Availability</span>
        <span className="w-36" aria-hidden />
      </div>
      <ul className="divide-y divide-line">
        {offers.map((o) => {
          const isBest = o === best;
          const out = o.stock === "OUT_OF_STOCK";
          const stock = STOCK[o.stock];
          const d = delivery(o, isDigital);
          // The offer's own label (typed in the admin) wins over the shop's default for digital goods.
          const sellerType = o.sellerType ?? (isDigital ? o.shop.digitalSellerType : null);
          const seller = sellerType ? SELLER[sellerType] : null;
          return (
            <li
              key={o.id}
              className={clsx(
                "grid gap-4 px-5 py-4 md:grid-cols-[2fr_1.3fr_1.5fr_auto] md:items-center",
                isBest && "bg-best-soft/50",
                out && "opacity-70",
              )}
            >
              <div className="flex min-w-0 items-start gap-3">
                <ShopLogo name={o.shop.name} logoUrl={o.shop.logoUrl} />
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    <Link href={`/shops/${o.shop.slug}`} className="hover:text-brand hover:underline">
                      {o.shop.name}
                    </Link>
                    {isBest && <span className="rounded-full bg-best px-2 py-0.5 text-[11px] font-bold text-white dark:text-ink">Best price</span>}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-fg-muted">
                    {o.shop.rating !== null && (
                      <span className="inline-flex items-center gap-1" title={o.shop.ratingSource ? `Rating source: ${o.shop.ratingSource}` : undefined}>
                        <Star className="size-3.5 fill-current text-amber-500" aria-hidden />
                        <span className="font-semibold text-fg">{o.shop.rating.toFixed(1)}</span>
                        <span>({o.shop.ratingCount.toLocaleString("en-IN")})</span>
                      </span>
                    )}
                    {o.shop.city && <span>{o.shop.city}</span>}
                  </p>
                  {(seller || o.condition !== "NEW") && (
                    <span className="mt-1.5 flex flex-wrap gap-1.5">
                      {seller && (
                        <span className={clsx("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold", seller.cls)}>
                          <seller.Icon className="size-3.5" aria-hidden /> {seller.label}
                        </span>
                      )}
                      {o.condition !== "NEW" && (
                        <span className="inline-flex items-center rounded-md bg-warn-soft px-1.5 py-0.5 text-[11px] font-semibold text-warn">
                          {o.condition === "REFURBISHED" ? "Refurbished" : "Used"}
                        </span>
                      )}
                    </span>
                  )}
                  {isDigital && sellerType === "MARKETPLACE" && (
                    <p className="mt-1 text-xs text-fg-muted">
                      Sold by {o.sellerName ?? "a third-party seller"}
                      {o.digitalRegion ? ` · Region: ${o.digitalRegion}` : ""}. Check the seller&apos;s rating, the key&apos;s region and the refund terms before buying.
                    </p>
                  )}
                </div>
              </div>

              <div>
                <p className="text-xl font-bold tracking-tight tabular-nums">{formatINR(o.total)}</p>
                <p className="text-xs text-fg-muted">
                  {o.shipping === null
                    ? `${formatINR(o.price)} + shipping (see shop)`
                    : o.shipping === 0
                      ? isDigital
                        ? "No shipping cost"
                        : "Free shipping"
                      : `${formatINR(o.price)} + ${formatINR(o.shipping)} shipping`}
                </p>
              </div>

              <div className="text-sm">
                <p className={clsx("font-semibold", stock.cls)}>{stock.label}</p>
                <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-fg-muted">
                  <d.Icon className="size-3.5" aria-hidden /> {d.text}
                </p>
                <p className="mt-0.5 text-xs text-fg-muted">
                  Price checked <RelativeTime iso={o.lastSeenAt.toISOString()} />
                </p>
              </div>

              <a
                href={`/api/go/${o.id}`}
                target="_blank"
                rel="sponsored nofollow noopener"
                className={clsx(
                  "inline-flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-sm font-semibold transition md:w-36",
                  isBest ? "bg-brand text-white hover:bg-brand-strong dark:text-ink" : "border border-line bg-surface hover:bg-muted",
                )}
              >
                Go to shop <ExternalLink className="size-4" aria-hidden />
                <span className="sr-only">(opens {o.shop.name} in a new tab)</span>
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
