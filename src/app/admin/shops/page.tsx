import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge, Notice, PageHeader } from "@/components/admin/page-header";
import { buttonClass } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/money";

export const metadata: Metadata = { title: "Shops" };
export const instant = false;

export default async function ShopsPage({ searchParams }: PageProps<"/admin/shops">) {
  await requireAdmin();
  const sp = await searchParams;
  const shops = await db.shop.findMany({
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: { _count: { select: { offers: true, sources: true } } },
  });

  return (
    <>
      <PageHeader
        title="Shops"
        description="Shops whose prices are compared: shipping rules, affiliate links, trust labels."
        actions={
          <Link href="/admin/shops/new" className={buttonClass("primary", "md")}>
            <Plus className="size-4" aria-hidden /> New shop
          </Link>
        }
      />
      {typeof sp.created === "string" && <Notice>Shop “{sp.created}” added.</Notice>}
      {sp.deleted && <Notice>Shop deleted.</Notice>}

      <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-fg-muted">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">Shop</th>
              <th scope="col" className="px-4 py-3 font-semibold">Shipping</th>
              <th scope="col" className="px-4 py-3 font-semibold">Affiliate</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">Offers</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">Feeds</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shops.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-fg-muted">No shops yet.</td></tr>
            )}
            {shops.map((s) => (
              <tr key={s.id} className="hover:bg-muted/50">
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-3">
                    <div className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-white">
                      {/* eslint-disable-next-line @next/next/no-img-element -- small logo, any origin */}
                      {s.logoUrl ? <img src={s.logoUrl} alt="" className="size-full object-contain p-1" /> : <span className="text-xs font-bold text-fg-muted">{s.name[0]}</span>}
                    </div>
                    <div>
                      <Link href={`/admin/shops/${s.id}`} className="font-medium hover:text-brand">{s.name}</Link>
                      <div className="mt-0.5 flex flex-wrap gap-1.5">
                        {!s.active && <Badge tone="warn">Inactive</Badge>}
                        {s.kind === "MARKETPLACE" && <Badge>Marketplace</Badge>}
                        {s.digitalSellerType && <Badge tone="brand">Digital: {s.digitalSellerType.toLowerCase()}</Badge>}
                        {s.city && <span className="text-xs text-fg-muted">{s.city}</span>}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-2.5 text-fg-muted">
                  {s.defaultShipping !== null ? formatINR(s.defaultShipping) : "—"}
                  {s.freeShippingFrom !== null && <span className="block text-xs">free from {formatINR(s.freeShippingFrom)}</span>}
                </td>
                <td className="px-4 py-2.5 text-fg-muted">
                  {s.affiliateNetwork ?? "—"}
                  {s.affiliateTemplate && <span className="block text-xs">template set</span>}
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums">{s._count.offers.toLocaleString("en-IN")}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{s._count.sources}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
