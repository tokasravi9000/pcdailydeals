import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Link2 } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { buttonClass } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth/session";
import { parseCrawlerConfig } from "@/lib/crawler/config";
import { BOT_USER_AGENT } from "@/lib/crawler/fetch";
import { db } from "@/lib/db";
import { DomainsTab } from "./domains-tab";
import { RunsTab, type SelectedCrawler } from "./runs-tab";
import { CrawlerSteps } from "./steps";
import { isTab, type CrawlerRow, type CrawlerTab as Tab, type RunRow } from "./util";
import { workerStatus } from "./worker-status";

export const metadata: Metadata = { title: "Crawler" };
export const instant = false;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const hostOf = (u: string) => {
  try {
    return new URL(u).host;
  } catch {
    return null;
  }
};

/** A queued or running run younger than this counts as active (older ones were cut off by a restart). */
const activeSince = () => new Date(Date.now() - 3 * 3_600_000);

export default async function CrawlerPage({ searchParams }: PageProps<"/admin/crawler">) {
  await requireAdmin();
  const sp = await searchParams;
  // The old "2. Create crawler" step: product pages are added on Shop pages now.
  if (one(sp.tab) === "crawler") redirect("/admin/shop-pages");
  const [domains, sources, worker] = await Promise.all([
    db.domainPolicy.findMany({ orderBy: { domain: "asc" } }),
    db.source.findMany({
      where: { type: "CRAWLER" },
      orderBy: { name: "asc" },
      include: {
        shop: { select: { name: true } },
        runs: { where: { status: { in: ["QUEUED", "RUNNING"] }, startedAt: { gt: activeSince() } }, select: { id: true }, take: 1 },
      },
    }),
    workerStatus(),
  ]);

  const configs = new Map(sources.map((s) => [s.id, parseCrawlerConfig(s.config)]));
  const crawlers: CrawlerRow[] = sources.map((s) => ({
    id: s.id,
    name: s.name,
    shopId: s.shopId,
    shopName: s.shop?.name ?? null,
    pages: configs.get(s.id)!.urls.length,
    browser: configs.get(s.id)!.browser,
    schedule: s.schedule,
    enabled: s.enabled,
    lastRunAt: s.lastRunAt?.toISOString() ?? null,
    lastStatus: s.lastStatus,
    active: s.runs.length > 0,
  }));

  const pagesPerDomain = new Map<string, number>();
  for (const c of configs.values()) for (const u of c.urls) {
    const h = hostOf(u);
    if (h) pagesPerDomain.set(h, (pagesPerDomain.get(h) ?? 0) + 1);
  }
  const allowed = domains.filter((d) => d.crawlAllowed);

  // Step 3 shows one crawler: ?crawler=, else the one that ran last.
  const wanted = one(sp.crawler);
  const pick = crawlers.find((c) => c.id === wanted) ?? [...crawlers].sort((a, b) => (b.lastRunAt ?? "").localeCompare(a.lastRunAt ?? ""))[0];
  let selected: SelectedCrawler | null = null;
  if (pick) {
    const urls = configs.get(pick.id)!.urls;
    const [runs, waiting] = await Promise.all([
      db.sourceRun.findMany({ where: { sourceId: pick.id }, orderBy: { startedAt: "desc" }, take: 20 }),
      db.offer.groupBy({ by: ["matchStatus"], where: { sourceId: pick.id, OR: [{ matchStatus: "PENDING_REVIEW" }, { matchStatus: "UNMATCHED", productId: null }] }, _count: true }),
    ]);
    const review = waiting.find((w) => w.matchStatus === "PENDING_REVIEW")?._count ?? 0;
    const none = waiting.find((w) => w.matchStatus === "UNMATCHED")?._count ?? 0;
    const hosts = [...new Set(urls.map(hostOf).filter((h): h is string => Boolean(h)))];
    selected = {
      row: pick,
      urls,
      runs: runs.map(
        (r): RunRow => ({
          id: r.id, status: r.status, startedAt: r.startedAt.toISOString(), finishedAt: r.finishedAt?.toISOString() ?? null, message: r.message,
          rowsRead: r.rowsRead, created: r.created, updated: r.updated, unchanged: r.unchanged, duplicates: r.duplicates, failed: r.failed, vanished: r.vanished,
          errors: (Array.isArray(r.errors) ? r.errors : []) as RunRow["errors"],
        }),
      ),
      waiting: review + none,
      matchingHref: `/admin/matching?source=${pick.id}${review === 0 && none > 0 ? "&tab=none" : ""}`,
      blockedHosts: hosts.filter((h) => !allowed.some((d) => d.domain === h)),
    };
  }

  const done: Record<Tab, boolean> = {
    domains: allowed.length > 0,
    runs: crawlers.some((c) => c.lastStatus === "SUCCESS" || c.lastStatus === "PARTIAL"),
  };
  // No ?tab=: open the first step that is not done yet.
  const tabParam = one(sp.tab);
  const initial: Tab = isTab(tabParam) ? tabParam : !done.domains || crawlers.length === 0 ? "domains" : "runs";
  const run = one(sp.run);

  return (
    <>
      <PageHeader
        title="Crawler"
        description={
          <>
            Allow the shops&apos; websites here and follow the runs. Add product pages and check prices on{" "}
            <Link href="/admin/shop-pages" className="font-medium text-brand hover:underline">Shop pages</Link>. Requests identify as{" "}
            <code className="break-all font-mono text-xs text-fg">{BOT_USER_AGENT}</code> (<Link href="/bot" className="text-brand hover:underline">bot page</Link>).
          </>
        }
        actions={
          <Link href="/admin/shop-pages" className={buttonClass("primary", "md")}>
            <Link2 className="size-4" aria-hidden /> Shop pages
          </Link>
        }
      />
      <CrawlerSteps
        initial={initial}
        done={done}
        panels={{
          domains: (
            <DomainsTab
              domains={domains}
              pagesPerDomain={pagesPerDomain}
              notice={one(sp.domain) === "deleted" ? "Domain deleted. Crawlers can no longer visit it." : sp.deleted ? "Crawler deleted, with its offers." : undefined}
            />
          ),
          runs: (
            <RunsTab
              crawlers={crawlers}
              selected={selected}
              worker={worker}
              notice={
                run === "started"
                  ? { text: `Crawl started${worker.mode === "worker" ? " by the worker" : ""}. Progress updates by itself.` }
                  : run === "busy"
                    ? { text: "A run of this crawler is already queued or going.", tone: "error" }
                    : undefined
              }
            />
          ),
        }}
      />
    </>
  );
}
