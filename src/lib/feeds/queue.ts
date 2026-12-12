import "server-only";
import { Queue } from "bullmq";
import { db } from "@/lib/db";
import { env } from "@/lib/env";

export const FEED_QUEUE = "feed-import";
export const SCHEDULE_TZ = "Asia/Kolkata";

/** `onlyUrls`: crawlers only, read just these pages (Shop pages → "Check now" for one product). */
export type FeedJob = { sourceId: string; runId?: string; onlyUrls?: string[] };

let queue: Queue<FeedJob> | null = null;

/** The BullMQ queue, or null when REDIS_URL is not set (imports then run inside the web app). */
export function feedQueue() {
  if (!env.REDIS_URL) return null;
  queue ??= new Queue<FeedJob>(FEED_QUEUE, {
    connection: { url: env.REDIS_URL, maxRetriesPerRequest: null },
    defaultJobOptions: { attempts: 1, removeOnComplete: 500, removeOnFail: 500 },
  });
  return queue;
}

export async function enqueueImport(sourceId: string, runId: string, onlyUrls?: string[]) {
  const q = feedQueue();
  if (!q) throw new Error("REDIS_URL is not set");
  await q.add("import", { sourceId, runId, ...(onlyUrls ? { onlyUrls } : {}) }, { jobId: `run-${runId}` });
}

/** Five cron fields: minute hour day month weekday, e.g. "0 *\/6 * * *". */
export const CRON_RE = /^\s*([\d*/,-]+)\s+([\d*/,-]+)\s+([\d*/,-]+)\s+([\d*/,-]+|[A-Za-z]{3})\s+([\d*/,-]+|[A-Za-z]{3}(-[A-Za-z]{3})?)\s*$/;

/** Makes the BullMQ job schedulers match the enabled sources with a schedule. */
export async function syncSchedules() {
  const q = feedQueue();
  if (!q) return { scheduled: 0, removed: 0 };
  const sources = await db.source.findMany({
    where: { enabled: true, schedule: { not: null }, type: { in: ["FEED_CSV", "FEED_XML", "FEED_JSON", "CRAWLER"] } },
    select: { id: true, schedule: true },
  });
  const wanted = new Set<string>();
  for (const s of sources) {
    if (!s.schedule || !CRON_RE.test(s.schedule)) continue;
    const key = `source-${s.id}`;
    wanted.add(key);
    await q.upsertJobScheduler(key, { pattern: s.schedule.trim(), tz: SCHEDULE_TZ }, { name: "import", data: { sourceId: s.id } });
  }
  let removed = 0;
  for (const job of await q.getJobSchedulers(0, -1)) {
    if (job.key && !wanted.has(job.key)) {
      await q.removeJobScheduler(job.key);
      removed++;
    }
  }
  return { scheduled: wanted.size, removed };
}
