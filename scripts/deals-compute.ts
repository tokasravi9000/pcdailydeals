/**
 * Recomputes today's deals (24 hours and 7 days) and removes unconfirmed guest alerts
 * older than 7 days. The worker does this every hour.
 *
 *   npm run deals:compute
 */
import "dotenv/config";
import { cleanupAlerts } from "@/lib/alerts/service";
import { db } from "@/lib/db";
import { computeDeals } from "@/lib/deals/compute";
import { notifyCatalogChanged } from "@/lib/feeds/revalidate";

async function main() {
  const d = await computeDeals();
  const removed = await cleanupAlerts();
  await notifyCatalogChanged();
  console.log(`Deals: ${d.DAY} in the last 24 hours, ${d.WEEK} in the last 7 days. Unconfirmed alerts removed: ${removed}.`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
