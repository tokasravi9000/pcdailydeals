import Link from "next/link";
import { AlertTriangle, Bot, CheckCircle2, GitMerge, Lightbulb, Loader2, Play, Server, Tag } from "lucide-react";
import { Notice } from "@/components/admin/page-header";
import { buttonClass } from "@/components/ui/button";
import { runCrawlerAction } from "./actions";
import { CrawlerPicker, CrawlRuns, LivePoll, StatusBadge } from "./runs-live";
import { StepIntro, StepLink } from "./steps";
import { HELP, type CrawlerRow, type RunRow } from "./util";
import type { WorkerStatus } from "./worker-status";

export type SelectedCrawler = { row: CrawlerRow; urls: string[]; runs: RunRow[]; waiting: number; matchingHref: string; blockedHosts: string[] };

export function RunsTab({ crawlers, selected, worker, notice }: { crawlers: CrawlerRow[]; selected: SelectedCrawler | null; worker: WorkerStatus; notice?: { text: string; tone?: "error" } }) {
  return (
    <>
      <StepIntro help={HELP.runs}>Start a run and watch it: pages are read slowly on purpose, at least 10 seconds apart, and this page updates by itself.</StepIntro>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      {!selected ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line bg-surface px-6 py-10 text-center">
          <Bot className="size-8 text-fg-muted" aria-hidden />
          <p className="font-semibold">Nothing checked yet</p>
          <p className="max-w-md text-sm text-fg-muted">Add products&apos; shop pages and press “Check all prices”. Their runs show up here.</p>
          <Link href="/admin/shop-pages" className={buttonClass("primary", "md")}>Go to Shop pages</Link>
        </div>
      ) : (
        <Selected crawlers={crawlers} s={selected} worker={worker} />
      )}

      <aside className="mt-8 flex items-start gap-3 rounded-2xl border border-line bg-muted/50 px-5 py-4 text-sm">
        <Lightbulb className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
        <p>
          Prefer a shop&apos;s feed (<Link href="/admin/sources" className="font-medium text-brand hover:underline">Feeds &amp; sources</Link>) when it has one. The crawler is for shops without a feed.
        </p>
      </aside>
    </>
  );
}

function Selected({ crawlers, s, worker }: { crawlers: CrawlerRow[]; s: SelectedCrawler; worker: WorkerStatus }) {
  const latest = s.runs[0];
  const active = s.row.active;
  const total = s.urls.length;
  return (
    <>
      <LivePoll active={active} />
      <div className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-wrap items-end gap-3">
          <CrawlerPicker crawlers={crawlers.map((c) => ({ id: c.id, name: c.name }))} value={s.row.id} />
          <Link href={`/admin/crawler/${s.row.id}#settings`} className={buttonClass("ghost", "sm")}>Settings</Link>
        </div>
        <form action={runCrawlerAction.bind(null, s.row.id, "tabs")}>
          <button type="submit" disabled={active} aria-busy={active || undefined} className={buttonClass("primary", "lg", "w-full sm:w-auto")}>
            {active ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Play className="size-5" aria-hidden />}
            {active ? "Crawl running…" : "Run now"}
          </button>
        </form>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-sm">
        {worker.mode === "inline" ? (
          <span className="inline-flex items-center gap-1.5 text-fg-muted"><Server className="size-4" aria-hidden /> Runs inside the web server (no Redis).</span>
        ) : worker.alive ? (
          <span className="inline-flex items-center gap-1.5 text-best"><CheckCircle2 className="size-4" aria-hidden /> Runs in the worker (running).</span>
        ) : worker.alive === false ? (
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-warn-soft px-2.5 py-1 font-medium text-warn">
            <AlertTriangle className="size-4" aria-hidden /> The worker is not running. Start it with npm run worker, or the job will wait.
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-fg-muted"><Server className="size-4" aria-hidden /> Runs in the worker (npm run worker). Redis did not say whether it is running.</span>
        )}
        <span className="text-fg-muted">{s.row.shopName ?? "No shop"} · {total} page{total === 1 ? "" : "s"}</span>
      </div>

      {s.blockedHosts.length > 0 && (
        <Notice tone="error">
          Not allowed, so these pages are skipped: {s.blockedHosts.join(", ")}. <StepLink tab="domains" className="font-semibold underline">Allow the domain in step 1</StepLink>.
        </Notice>
      )}

      {active && latest && <Progress run={latest} total={total} />}

      <section aria-labelledby="runs-title" className="mt-6 rounded-2xl border border-line bg-surface p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 id="runs-title" className="text-lg font-semibold">Runs</h2>
          <div className="flex flex-wrap gap-2">
            <Link href={s.row.shopId ? `/admin/offers?shop=${s.row.shopId}` : "/admin/offers"} className={buttonClass("secondary", "sm")}>
              <Tag className="size-3.5" aria-hidden /> View offers
            </Link>
            <Link href={s.matchingHref} className={buttonClass("secondary", "sm")} title="Offers of this crawler that wait for a product match">
              <GitMerge className="size-3.5" aria-hidden /> Matching queue ({s.waiting})
            </Link>
            <Link href={HELP.result} className={buttonClass("ghost", "sm")}>How to check the result</Link>
          </div>
        </div>
        <CrawlRuns runs={s.runs} urls={s.urls} />
      </section>
    </>
  );
}

function Progress({ run, total }: { run: RunRow; total: number }) {
  const pct = total ? Math.min(100, Math.round((run.rowsRead / total) * 100)) : 0;
  return (
    <section aria-label="Run progress" className="mt-6 rounded-2xl border border-brand/30 bg-brand-soft/40 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">
          {run.status === "QUEUED" ? "Waiting to start…" : `${run.rowsRead} of ${total} pages fetched`}
        </p>
        <StatusBadge status={run.status} />
      </div>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={run.rowsRead} aria-label="Pages fetched">
        <div className="h-full rounded-full bg-brand transition-[width] duration-700" style={{ width: `${pct}%` }} />
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
        {([["Offers created", run.created], ["Offers updated", run.updated], ["Errors", run.failed]] as const).map(([k, n]) => (
          <div key={k}>
            <dt className="text-xs text-fg-muted">{k}</dt>
            <dd className="text-xl font-semibold tabular-nums">{n}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-fg-muted">Updates every 5 seconds; counts are saved every 10 pages.</p>
    </section>
  );
}
