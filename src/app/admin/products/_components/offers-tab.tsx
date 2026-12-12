"use client";

import clsx from "clsx";
import { ExternalLink, Plus, Rss, Trash2, Trophy } from "lucide-react";
import { useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { buttonClass } from "@/components/ui/button";
import { checkboxClass, inputClass, selectClass } from "@/components/ui/styles";
import { formatINR } from "@/lib/money";
import type { ProductFormOptions } from "@/lib/products/load";
import { CONDITIONS, emptyOffer, SELLER_TYPES, STOCK_STATUSES, type OfferInput, type ProductInput } from "@/lib/products/schema";
import { aria, FieldShell, Section, useFieldId } from "./field";

const STOCK_LABEL: Record<(typeof STOCK_STATUSES)[number], string> = {
  IN_STOCK: "In stock", LOW_STOCK: "Low stock", OUT_OF_STOCK: "Out of stock", PREORDER: "Pre-order", UNKNOWN: "Unknown",
};
const CONDITION_LABEL = { NEW: "New", REFURBISHED: "Refurbished", USED: "Used" } as const;
const SELLER_LABEL = { OFFICIAL: "Official store", AUTHORIZED: "Authorised seller", MARKETPLACE: "Marketplace seller" } as const;

type Shop = ProductFormOptions["shops"][number];

/** Paise, or null when the price field is not a valid amount yet. */
function totalOf(o: OfferInput, shop: Shop | undefined) {
  if (!/^\d+(\.\d{1,2})?$/.test(o.price.trim())) return null;
  const price = Math.round(Number(o.price) * 100);
  let ship: number;
  if (o.shipping.trim() !== "") ship = Math.round(Number(o.shipping) * 100) || 0;
  else if (shop?.freeShippingFrom !== null && shop?.freeShippingFrom !== undefined && price >= shop.freeShippingFrom) ship = 0;
  else ship = shop?.defaultShipping ?? 0;
  return price + ship;
}
const counts = (o: OfferInput) => o.active && o.stock !== "OUT_OF_STOCK";

export function OffersTab({ shops }: { shops: Shop[] }) {
  const fid = useFieldId();
  const { control, register, formState: { errors } } = useFormContext<ProductInput>();
  const { fields, append, remove } = useFieldArray({ control, name: "offers", keyName: "_k" });
  const offers = useWatch({ control, name: "offers" });
  const shopById = new Map(shops.map((s) => [s.id, s]));
  const totals = offers.map((o) => (counts(o) ? totalOf(o, shopById.get(o.shopId)) : null));
  const best = totals.reduce<number | null>((m, t) => (t !== null && (m === null || t < m) ? t : m), null);
  const bestIdx = best === null ? -1 : totals.indexOf(best);
  const offerErrors = (errors.offers ?? []) as unknown as Record<string, { message?: string } | undefined>[];

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-5 py-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-fg-muted">Lowest total price</p>
          <p className="text-2xl font-bold tabular-nums">{best !== null ? formatINR(best) : "—"}</p>
          <p className="text-xs text-fg-muted">Price + shipping of active offers that are not out of stock. Recalculated on save.</p>
        </div>
        <button type="button" className={buttonClass("secondary", "md")} onClick={() => append(emptyOffer(""))} disabled={fields.length >= 100}>
          <Plus className="size-4" aria-hidden /> Add offer
        </button>
      </div>

      {fields.length === 0 && (
        <p className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-fg-muted">
          No offers yet. Add one by hand, or import a shop feed under Feeds &amp; sources: offers with this product&apos;s EAN are linked automatically.
        </p>
      )}

      {fields.map((f, i) => {
        const o = offers[i] ?? f;
        const feed = o.origin === "feed";
        const err = offerErrors[i] ?? {};
        const id = (k: string) => fid(`offer-${i}-${k}`);
        const shop = shopById.get(o.shopId);
        const total = totals[i];
        return (
          <Section
            key={f._k}
            title={shop?.name ?? (feed ? "Feed offer" : "New offer")}
            className={clsx(!o.active && "opacity-70", i === bestIdx && "border-best")}
            description={
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {feed ? (
                  <span className="inline-flex items-center gap-1"><Rss className="size-3.5" aria-hidden /> From feed “{o.sourceName}”: prices update on each import</span>
                ) : (
                  <span>Typed in by hand</span>
                )}
                {total !== null && <span className="font-semibold text-fg tabular-nums">Total {formatINR(total)}</span>}
                {i === bestIdx && <span className="inline-flex items-center gap-1 font-semibold text-best"><Trophy className="size-3.5" aria-hidden /> Lowest</span>}
              </span>
            }
          >
            {feed ? (
              <div className="grid gap-3 text-sm sm:grid-cols-4">
                <Fact label="Price">{o.price ? formatINR(Math.round(Number(o.price) * 100)) : "—"}</Fact>
                <Fact label="Shipping">{o.shipping ? formatINR(Math.round(Number(o.shipping) * 100)) : "Shop default"}</Fact>
                <Fact label="Stock">{STOCK_LABEL[o.stock]}</Fact>
                <Fact label="Condition">{CONDITION_LABEL[o.condition]}</Fact>
                <a href={o.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 truncate text-brand hover:underline sm:col-span-4">
                  {o.url} <ExternalLink className="size-3.5 shrink-0" aria-hidden />
                </a>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <FieldShell id={id("shop")} label="Shop" required error={err.shopId?.message} className="lg:col-span-2">
                  <select {...aria(id("shop"), err.shopId?.message)} {...register(`offers.${i}.shopId`)} className={selectClass}>
                    <option value="">Pick a shop…</option>
                    {shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </FieldShell>
                <FieldShell id={id("price")} label="Price (₹)" required error={err.price?.message}>
                  <input {...aria(id("price"), err.price?.message)} {...register(`offers.${i}.price`)} inputMode="decimal" placeholder="12999" className={`${inputClass} tabular-nums`} />
                </FieldShell>
                <FieldShell
                  id={id("ship")}
                  label="Shipping (₹)"
                  error={err.shipping?.message}
                  hint={shop?.defaultShipping !== null && shop?.defaultShipping !== undefined ? `Empty = shop default ${formatINR(shop.defaultShipping)}${shop.freeShippingFrom ? `, free from ${formatINR(shop.freeShippingFrom)}` : ""}` : "Empty = free / unknown"}
                >
                  <input {...aria(id("ship"), err.shipping?.message, true)} {...register(`offers.${i}.shipping`)} inputMode="decimal" placeholder="0" className={`${inputClass} tabular-nums`} />
                </FieldShell>
                <FieldShell id={id("url")} label="Product URL at the shop" required error={err.url?.message} className="sm:col-span-2">
                  <input {...aria(id("url"), err.url?.message)} {...register(`offers.${i}.url`)} type="url" placeholder="https://shop.example/product/…" className={inputClass} />
                </FieldShell>
                <FieldShell id={id("aff")} label="Affiliate URL" error={err.affiliateUrl?.message} hint="Empty = built from the shop's affiliate template." className="sm:col-span-2">
                  <input {...aria(id("aff"), err.affiliateUrl?.message, true)} {...register(`offers.${i}.affiliateUrl`)} type="url" className={inputClass} />
                </FieldShell>
                <FieldShell id={id("stock")} label="Stock" error={err.stock?.message}>
                  <select {...aria(id("stock"), err.stock?.message)} {...register(`offers.${i}.stock`)} className={selectClass}>
                    {STOCK_STATUSES.map((s) => <option key={s} value={s}>{STOCK_LABEL[s]}</option>)}
                  </select>
                </FieldShell>
                <FieldShell id={id("days")} label="Delivery (days)" error={err.deliveryDays?.message}>
                  <input {...aria(id("days"), err.deliveryDays?.message)} {...register(`offers.${i}.deliveryDays`)} inputMode="numeric" placeholder="3" className={inputClass} />
                </FieldShell>
                <FieldShell id={id("cond")} label="Condition" error={err.condition?.message}>
                  <select {...aria(id("cond"), err.condition?.message)} {...register(`offers.${i}.condition`)} className={selectClass}>
                    {CONDITIONS.map((c) => <option key={c} value={c}>{CONDITION_LABEL[c]}</option>)}
                  </select>
                </FieldShell>
                <FieldShell id={id("seller")} label="Seller type" error={err.sellerType?.message}>
                  <select {...aria(id("seller"), err.sellerType?.message)} {...register(`offers.${i}.sellerType`)} className={selectClass}>
                    <option value="">Not specified</option>
                    {SELLER_TYPES.map((s) => <option key={s} value={s}>{SELLER_LABEL[s]}</option>)}
                  </select>
                </FieldShell>
              </div>
            )}
            <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" {...register(`offers.${i}.active`)} className={checkboxClass} />
                Active (shown on the site)
              </label>
              {!feed && (
                <button type="button" onClick={() => remove(i)} className={buttonClass("ghost", "sm", "hover:!text-danger")}>
                  <Trash2 className="size-4" aria-hidden /> Remove
                </button>
              )}
            </div>
          </Section>
        );
      })}
      {fields.length > 0 && (
        <p className="text-xs text-fg-muted">Every price change is recorded in the price history; the product page shows the chart.</p>
      )}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-fg-muted">{label}</p>
      <p className="font-medium">{children}</p>
    </div>
  );
}
