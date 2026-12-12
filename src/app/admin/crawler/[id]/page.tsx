import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Play, Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { Notice, PageHeader } from "@/components/admin/page-header";
import { buttonClass } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth/session";
import { parseCrawlerConfig } from "@/lib/crawler/config";
import { hasPlaywright } from "@/lib/crawler/fetch";
import { isLinksCrawler } from "@/lib/crawler/links";
import { db } from "@/lib/db";
import { feedQueue } from "@/lib/feeds/queue";
import { AutoRefresh } from "../../sources/forms";
import { RunsTable } from "../../sources/runs-table";
import { shopOptions } from "../../sources/shops";
import { scheduleLabel } from "../../sources/ui";
import { deleteCrawlerAction, runCrawlerAction } from "../actions";
import { CrawlerForm } from "../crawler-form";

export const metadata: Metadata = { title: "Crawler" };
export const instant = false;

export default async function CrawlerDetailPage({ params, searchParams }: PageProps<"/admin/crawler/[id]">) {
  await requireAdmin();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const source = await db.source.findFirst({
    where: { id, type: "CRAWLER" },
    include: {
      shop: { select: { name: true } },
      runs: { orderBy: { startedAt: "desc" }, take: 15 },
      _count: { select: { offers: true } },
    },
  });
  if (!source) notFound();
  const config = parseCrawlerConfig(source.config);
  const active = source.runs.some((r) => r.status === "QUEUED" || r.status === "RUNNING");

  const hosts = [...new Set(config.urls.flatMap((u) => { try { return [new URL(u).host]; } catch { return []; } }))];
  const [shops, policies, allowed, offers] = await Promise.all([
    shopOptions(),
    db.domainPolicy.findMany({ where: { domain: { in: hosts } } }),
    db.domainPolicy.findMany({ where: { crawlAllowed: true }, select: { domain: true, crawlDelayMs: true } }),
    db.offer.groupBy({ by: ["matchStatus"], where: { sourceId: id }, _count: true }),
  ]);
  const blocked = hosts.filter((h) => !policies.some((p) => p.domain === h && p.crawlAllowed));
  const matched = offers.filter((o) => o.matchStatus === "AUTO_MATCHED" || o.matchStatus === "APPROVED").reduce((n, o) => n + o._count, 0);
  const waiting = offers.find((o) => o.matchStatus === "PENDING_REVIEW")?._count ?? 0;

  return (
    <>
      <AutoRefresh active={active} />
      <PageHeader
        title={source.name}
        description={
          <>
            {source.shop?.name ?? "No shop"} · {config.urls.length} pages · {scheduleLabel(source.schedule)} · {source._count.offers.toLocaleString("en-IN")} offers (
            {matched.toLocaleString("en-IN")} matched{waiting ? <>, <Link href="/admin/matching" className="underline">{waiting} in the matching queue</Link></> : null})
          </>
        }
        back={{ href: `/admin/crawler?tab=runs&crawler=${source.id}`, label: "Crawler" }}
        actions={
          <form action={runCrawlerAction.bind(null, source.id, "detail")}>
            <button type="submit" disabled={active} className={buttonClass("primary", "md")}>
              <Play className="size-4" aria-hidden /> {active ? "Crawl running…" : "Run now"}
            </button>
          </form>
        }
      />
            {sp.run === "started" && <Notice>Crawl started{feedQueue() ? " by the worker" : ""}. Pages are read one every 10 seconds or slower, so this takes a while. This page updates by itself.</Notice>}
      {sp.run === "busy" && <Notice tone="error">A run of this crawler is already queued or going.</Notice>}
      {blocked.length > 0 && (
        <Notice tone="error">
          Not allowed yet, so these pages are skipped: {blocked.join(", ")}. <Link href="/admin/crawler?tab=domains" className="underline">Allow the domain</Link> after checking the shop&apos;s terms.
        </Notice>
      )}

      <RunsTable runs={source.runs} kind="crawler" />

      {isLinksCrawler(source) ? (
        <section aria-labelledby="settings" className="mt-8 rounded-2xl border border-line bg-surface p-6">
          <h2 id="settings" className="text-lg font-semibold">Settings</h2>
          <p className="mt-1 text-sm text-fg-muted">
            This crawler belongs to <Link href="/admin/shop-pages" className="font-medium text-brand hover:underline">Shop pages</Link>: its pages are the
            {" "}{source.shop?.name ?? "shop"} pages linked to products there. Add, remove and check pages on Shop pages.
          </p>
        </section>
      ) : (
        <>
        <section aria-labelledby="settings" className="mt-8 rounded-2xl border border-line bg-surface p-6">
          <h2 id="settings" className="mb-5 text-lg font-semibold">Settings</h2>
          <CrawlerForm
            shops={shops}
            domains={allowed.map((d) => ({ domain: d.domain, delaySec: Math.round(d.crawlDelayMs / 1000) }))}
            redis={Boolean(feedQueue())}
            browserAvailable={hasPlaywright()}
            initial={{
              id: source.id, name: source.name, shopId: source.shopId ?? "", urls: config.urls.join("\n"),
              priceSelector: config.priceSelector ?? "", stockSelector: config.stockSelector ?? "",
              shippingSelector: config.shippingSelector ?? "", titleSelector: config.titleSelector ?? "",
              browser: config.browser, schedule: source.schedule ?? "", enabled: source.enabled,
            }}
          />
        </section>

        <section aria-labelledby="danger" className="mt-8 rounded-2xl border border-danger/30 p-6">
          <h2 id="danger" className="text-lg font-semibold">Delete crawler</h2>
          <p className="mt-1 text-sm text-fg-muted">Deletes the crawler, its {source._count.offers} offers with their price history, and its run log. Products stay.</p>
          <form action={deleteCrawlerAction.bind(null, source.id)} className="mt-3">
            <ConfirmButton message={`Delete “${source.name}” and its ${source._count.offers} offers?`} className={buttonClass("danger", "md")}>
              <Trash2 className="size-4" aria-hidden /> Delete crawler
            </ConfirmButton>
          </form>
        </section>
        </>
      )}
    </>
  );
}
