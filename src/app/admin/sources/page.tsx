import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge, Notice, PageHeader } from "@/components/admin/page-header";
import { RelativeTime } from "@/components/ui/relative-time";
import { buttonClass } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { parseFeedConfig } from "@/lib/feeds/config";
import { feedQueue } from "@/lib/feeds/queue";
import { RunStatusBadge, scheduleLabel } from "./ui";
import { flipkartCredentials } from "@/lib/env";
import { FLIPKART_ADAPTER, parseFlipkartConfig } from "@/lib/sources/flipkart/import";
import { addFlipkartSourceAction } from "./flipkart-actions";

export const metadata: Metadata = { title: "Feeds & sources" };
export const instant = false;

export default async function SourcesPage({ searchParams }: PageProps<"/admin/sources">) {
  await requireAdmin();
  const sp = await searchParams;
  const sources = await db.source.findMany({
    orderBy: [{ adapter: "asc" }, { name: "asc" }],
    include: { shop: { select: { name: true } }, _count: { select: { offers: true } } },
  });
  const redis = Boolean(feedQueue());
  const builtIn = (a: string) => a === "seed" || a === "manual";
  const feeds = sources.filter((s) => !builtIn(s.adapter));
  const seeds = sources.filter((s) => builtIn(s.adapter));

  return (
    <>
      <PageHeader
        title="Feeds & sources"
        description="Affiliate and shop product feeds (CSV, XML, JSON). Each import updates prices and stock, records price history and marks products that left the feed as out of stock."
        actions={
          <div className="flex flex-wrap gap-2">
            {flipkartCredentials && !sources.some((s) => s.adapter === FLIPKART_ADAPTER) && (
              <form action={addFlipkartSourceAction}>
                <button type="submit" className={buttonClass("secondary", "md")}>
                  <Plus className="size-4" aria-hidden /> Add Flipkart (API)
                </button>
              </form>
            )}
            <Link href="/admin/sources/new" className={buttonClass("primary", "md")}>
              <Plus className="size-4" aria-hidden /> New source
            </Link>
          </div>
        }
      />
      {sp.deleted && <Notice>Source deleted, with its offers.</Notice>}
      {sp.flipkart === "no-keys" && <Notice tone="error">Add FK_AFFILIATE_ID and FK_AFFILIATE_TOKEN to .env first (see docs/flipkart-import.md).</Notice>}
      {!redis && (
        <p className="mb-6 rounded-xl border border-line bg-muted/60 px-4 py-3 text-sm text-fg-muted">
          <strong className="text-fg">No Redis configured:</strong> “Run now” imports inside the web server and schedules are paused.
          Set <code className="font-mono">REDIS_URL</code> and start <code className="font-mono">npm run worker</code> for scheduled imports.
        </p>
      )}

      <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-fg-muted">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">Source</th>
              <th scope="col" className="px-4 py-3 font-semibold">Shop</th>
              <th scope="col" className="px-4 py-3 font-semibold">Schedule</th>
              <th scope="col" className="px-4 py-3 font-semibold">Last run</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">Offers</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {feeds.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-fg-muted">
                  No feeds yet. Try one of the files in <code className="font-mono">samples/feeds</code>.
                </td>
              </tr>
            )}
            {[...feeds, ...seeds].map((s) => {
              const config = parseFeedConfig(s.config);
              const flipkart = s.adapter === FLIPKART_ADAPTER;
              return (
                <tr key={s.id} className="hover:bg-muted/50">
                  <td className="px-4 py-2.5">
                    <Link href={`/admin/sources/${s.id}`} className="font-medium hover:text-brand">{s.name}</Link>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-fg-muted">
                      {s.adapter === "seed" ? <Badge>Demo data (seed)</Badge> : s.adapter === "manual" ? <Badge>Typed in admin</Badge> : flipkart ? <Badge tone="brand">API</Badge> : <Badge tone="brand">{config.format.toUpperCase()}</Badge>}
                      {flipkart ? (
                        <span className="truncate">{parseFlipkartConfig(s.config).mode === "products" ? "Your products" : "Whole categories"}</span>
                      ) : (
                        !builtIn(s.adapter) && <span className="truncate">{config.url ? "URL" : config.fileName ?? "upload"}</span>
                      )}
                      {!s.enabled && !builtIn(s.adapter) && <Badge tone="warn">Off</Badge>}
                    </div>
                  </td>
                  <td className="px-4 py-2.5">{s.shop?.name ?? <span className="text-fg-muted">Several (column)</span>}</td>
                  <td className="px-4 py-2.5 text-fg-muted">{builtIn(s.adapter) ? "—" : scheduleLabel(s.schedule)}</td>
                  <td className="px-4 py-2.5">
                    {s.lastRunAt ? (
                      <span className="flex items-center gap-2">
                        <RunStatusBadge status={s.lastStatus} /> <RelativeTime iso={s.lastRunAt.toISOString()} className="text-xs text-fg-muted" />
                      </span>
                    ) : (
                      <span className="text-fg-muted">Never</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{s._count.offers.toLocaleString("en-IN")}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
