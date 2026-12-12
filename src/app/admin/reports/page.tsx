import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { cleanParams, one } from "@/components/admin/pager";
import { buttonClass } from "@/components/ui/button";
import { selectClass } from "@/components/ui/styles";
import { getClickReport, REPORT_RANGES } from "@/lib/admin/reports";
import { requireAdmin } from "@/lib/auth/session";
import { productPath, withQuery } from "@/lib/catalog/paths";
import { formatINR } from "@/lib/money";
import { ClicksChart } from "./clicks-chart";

export const metadata: Metadata = { title: "Clicks & revenue" };
export const instant = false;

/** Estimates in whole rupees: paise would suggest a precision they don't have. */
const approx = (paise: number) => formatINR(Math.round(paise / 100) * 100);
const pct = (n: number | null) => (n === null ? "—" : `${(n * 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })} %`);

export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  await requireAdmin();
  const sp = await searchParams;
  const days = (REPORT_RANGES as readonly number[]).includes(Number(one(sp.days))) ? Number(one(sp.days)) : 30;
  const shop = one(sp.shop);
  const r = await getClickReport(days, shop || undefined);
  const q = cleanParams({ days: days === 30 ? "" : String(days), shop });
  const avg = r.totals.clicks ? Math.round(r.totals.sum / r.totals.clicks) : 0;

  const tiles = [
    { label: "Shop clicks", value: r.totals.clicks.toLocaleString("en-IN"), note: `${r.totals.bots.toLocaleString("en-IN")} bot clicks left out` },
    { label: "Visitors", value: r.totals.visitors.toLocaleString("en-IN"), note: "Unique per day, added up" },
    { label: "Average order value", value: r.totals.clicks ? approx(avg) : "—", note: "Offer total at the click" },
    { label: "Estimated revenue", value: approx(r.totals.revenue), note: "Order value × conversion × commission" },
  ];

  return (
    <>
      <PageHeader
        title="Clicks & revenue"
        description="“Go to shop” clicks recorded by /api/go. No IP addresses are stored. Revenue is an estimate from each shop's conversion and commission rates — check real numbers in the affiliate networks."
        actions={
          <a href={withQuery("/admin/reports/export", q)} className={buttonClass("secondary", "md")} download>
            <Download className="size-4" aria-hidden /> CSV
          </a>
        }
      />

      <form className="mb-6 flex flex-wrap items-end gap-2">
        <div role="group" aria-label="Period" className="inline-flex rounded-xl border border-line bg-muted p-1">
          {REPORT_RANGES.map((d) => (
            <Link
              key={d}
              href={withQuery("/admin/reports", cleanParams({ days: d === 30 ? "" : String(d), shop }))}
              aria-current={days === d ? "true" : undefined}
              className={`h-9 rounded-lg px-3 text-sm font-semibold leading-9 ${days === d ? "bg-surface text-fg shadow-sm" : "text-fg-muted hover:text-fg"}`}
            >
              {d === 365 ? "1 year" : `${d} days`}
            </Link>
          ))}
        </div>
        {days !== 30 && <input type="hidden" name="days" value={days} />}
        <div>
          <label htmlFor="rshop" className="sr-only">Shop</label>
          <select id="rshop" name="shop" defaultValue={shop} className={`${selectClass} h-11 w-56`}>
            <option value="">All shops</option>
            {r.shopList.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <button type="submit" className={buttonClass("secondary", "md")}>Apply</button>
      </form>

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((t) => (
          <li key={t.label} className="rounded-2xl border border-line bg-surface p-5">
            <p className="text-sm text-fg-muted">{t.label}</p>
            <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums">{t.value}</p>
            <p className="mt-1 text-xs text-fg-muted">{t.note}</p>
          </li>
        ))}
      </ul>
      {r.missingRates.length > 0 && (
        <p className="mt-4 rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn">
          No revenue estimate for {r.missingRates.join(", ")}: set the commission and conversion rates under{" "}
          <Link href="/admin/shops" className="font-semibold underline">Shops</Link>.
        </p>
      )}

      <section aria-labelledby="perday" className="mt-6 rounded-2xl border border-line bg-surface p-6">
        <h2 id="perday" className="mb-4 text-lg font-semibold">Clicks per day</h2>
        {r.totals.clicks === 0 ? <p className="text-sm text-fg-muted">No clicks in this period yet.</p> : <ClicksChart data={r.daily} />}
      </section>

      <section aria-labelledby="pershop" className="mt-6 rounded-2xl border border-line bg-surface p-6">
        <h2 id="pershop" className="mb-4 text-lg font-semibold">Per shop</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-fg-muted">
              <tr>
                {["Shop", "Clicks", "Share", "Visitors", "Avg order", "Conversion", "Commission", "Est. revenue"].map((h, i) => (
                  <th key={h} scope="col" className={`py-2 pr-4 font-semibold ${i ? "text-right" : ""}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {r.shops.length === 0 && <tr><td colSpan={8} className="py-6 text-center text-fg-muted">No clicks.</td></tr>}
              {r.shops.map((s) => (
                <tr key={s.shop.id}>
                  <td className="py-2 pr-4 font-medium">
                    <Link href={withQuery("/admin/reports", cleanParams({ days: days === 30 ? "" : String(days), shop: s.shop.id }))} className="hover:text-brand">{s.shop.name}</Link>
                  </td>
                  <td className="py-2 pr-4 text-right tabular-nums">{s.clicks.toLocaleString("en-IN")}</td>
                  <td className="py-2 pr-4 text-right tabular-nums">{r.totals.clicks ? `${Math.round((s.clicks / r.totals.clicks) * 100)} %` : "—"}</td>
                  <td className="py-2 pr-4 text-right tabular-nums">{s.visitors.toLocaleString("en-IN")}</td>
                  <td className="py-2 pr-4 text-right tabular-nums">{approx(s.sum / Math.max(s.clicks, 1))}</td>
                  <td className="py-2 pr-4 text-right tabular-nums">{pct(s.shop.conversionRate)}</td>
                  <td className="py-2 pr-4 text-right tabular-nums">{pct(s.shop.commissionRate)}</td>
                  <td className="py-2 pr-4 text-right font-semibold tabular-nums">{approx(s.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[2fr_1fr]">
        <section aria-labelledby="perproduct" className="rounded-2xl border border-line bg-surface p-6">
          <h2 id="perproduct" className="mb-4 text-lg font-semibold">Top products</h2>
          {r.products.length === 0 ? (
            <p className="text-sm text-fg-muted">No clicks.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-fg-muted">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-semibold">Product</th>
                  <th scope="col" className="py-2 pr-4 text-right font-semibold">Clicks</th>
                  <th scope="col" className="py-2 text-right font-semibold">Est. revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {r.products.map((p) => (
                  <tr key={p.id}>
                    <td className="py-1.5 pr-4">
                      {p.product ? (
                        <a href={productPath(p.product.category.slug, p.product.slug)} target="_blank" rel="noopener noreferrer" className="hover:text-brand">{p.product.name}</a>
                      ) : (
                        <span className="text-fg-muted">(deleted product)</span>
                      )}
                    </td>
                    <td className="py-1.5 pr-4 text-right tabular-nums">{p.clicks.toLocaleString("en-IN")}</td>
                    <td className="py-1.5 text-right tabular-nums">{approx(p.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section aria-labelledby="perpage" className="rounded-2xl border border-line bg-surface p-6">
          <h2 id="perpage" className="mb-4 text-lg font-semibold">Where clicks happen</h2>
          {r.pages.length === 0 ? (
            <p className="text-sm text-fg-muted">No clicks.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {r.pages.map((p) => (
                <li key={p.path} className="flex justify-between gap-3 py-1.5">
                  <code className="min-w-0 truncate font-mono text-xs">{p.path}</code>
                  <span className="tabular-nums">{p.clicks.toLocaleString("en-IN")}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
