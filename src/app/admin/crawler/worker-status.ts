import "server-only";
import { feedQueue } from "@/lib/feeds/queue";

export type WorkerStatus = { mode: "inline" } | { mode: "worker"; alive: boolean | null };

/**
 * How "Run now" executes: inside the web server (no Redis) or by the worker. The worker is
 * "alive" when at least one is connected to the queue (BullMQ lists its Redis clients);
 * null when Redis does not tell (e.g. CLIENT LIST disabled) or does not answer in time.
 */
export async function workerStatus(): Promise<WorkerStatus> {
  const q = feedQueue();
  if (!q) return { mode: "inline" };
  try {
    const n = await Promise.race([q.getWorkersCount(), new Promise<never>((_, no) => setTimeout(() => no(new Error("timeout")), 2000))]);
    return { mode: "worker", alive: n > 0 };
  } catch {
    return { mode: "worker", alive: null };
  }
}
