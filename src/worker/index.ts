/**
 * Background worker: runs feed imports from the BullMQ queue and keeps the import
 * schedules in sync with the admin settings.
 *
 *   npm run worker            (needs REDIS_URL; run it next to the web app)
 */
import "dotenv/config";
import { Worker } from "bullmq";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { runImport } from "@/lib/feeds/import";
import { runCrawl } from "@/lib/crawler/run";
import { FEED_QUEUE, syncSchedules, type FeedJob } from "@/lib/feeds/queue";
import { notifyCatalogChanged } from "@/lib/feeds/revalidate";
import { reindexAll } from "@/lib/search/sync";
import { cleanupAlerts } from "@/lib/alerts/service";
import { computeDeals } from "@/lib/deals/compute";

if (!env.REDIS_URL) {
  console.error("REDIS_URL is not set. Without Redis, imports run inside the web app (Admin → Feeds → Run now) and schedules are off.");
  process.exit(1);
}

const worker = new Worker<FeedJob>(
  FEED_QUEUE,
  async (job) => {
    const started = Date.now();
    // Crawlers and feeds share the queue; crawlers pace themselves per domain.
    const kind = await db.source.findUnique({ where: { id: job.data.sourceId }, select: { type: true } });
    const summary =
      kind?.type === "CRAWLER"
        ? await runCrawl(job.data.sourceId, { runId: job.data.runId, onlyUrls: job.data.onlyUrls })
        : await runImport(job.data.sourceId, { runId: job.data.runId });
    console.log(
      `[import] source=${job.data.sourceId} ${summary.status} rows=${summary.rowsRead} new=${summary.created} updated=${summary.updated} ` +
        `unchanged=${summary.unchanged} failed=${summary.failed} vanished=${summary.vanished} in ${((Date.now() - started) / 1000).toFixed(1)}s`,
    );
    if (summary.created || summary.updated || summary.vanished) await notifyCatalogChanged();
    return summary;
  },
  { connection: { url: env.REDIS_URL, maxRetriesPerRequest: null }, concurrency: 2 },
);

worker.on("failed", (job, err) => console.error(`[import] job ${job?.id} failed:`, err.message));
worker.on("error", (err) => console.error("[worker]", err.message));

async function resync() {
  try {
    const r = await syncSchedules();
    console.log(`[schedules] ${r.scheduled} active, ${r.removed} removed`);
  } catch (e) {
    console.error("[schedules]", e instanceof Error ? e.message : e);
  }
}
void resync();
// The admin also syncs on save; this catches anything changed while Redis was down.
const timer = setInterval(resync, 10 * 60_000);

/** Full search re-index at start and once a day, so the index never drifts from the database. */
async function reindex() {
  if (!env.MEILI_URL) return;
  try {
    const r = await reindexAll();
    console.log(`[search] index rebuilt, ${r.indexed} products`);
  } catch (e) {
    console.error("[search]", e instanceof Error ? e.message : e);
  }
}
void reindex();
const reindexTimer = setInterval(reindex, 24 * 60 * 60_000);

/** Deals every hour (prices move during the day); unconfirmed guest alerts are cleared at the same time. */
async function hourly() {
  try {
    const d = await computeDeals();
    const removed = await cleanupAlerts();
    if (d.DAY || d.WEEK) await notifyCatalogChanged();
    console.log(`[deals] ${d.DAY} today, ${d.WEEK} this week${removed ? `; ${removed} unconfirmed alerts removed` : ""}`);
  } catch (e) {
    console.error("[deals]", e instanceof Error ? e.message : e);
  }
}
void hourly();
const hourlyTimer = setInterval(hourly, 60 * 60_000);
console.log(`[worker] listening on "${FEED_QUEUE}"`);

async function shutdown(signal: string) {
  console.log(`[worker] ${signal}, finishing current jobs…`);
  clearInterval(timer);
  clearInterval(reindexTimer);
  clearInterval(hourlyTimer);
  await worker.close();
  await db.$disconnect();
  process.exit(0);
}
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
