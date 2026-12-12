/**
 * Runs the matcher over all offers without a product (and re-scores the review queue).
 * The same as Admin → Matching queue → "Run matcher".
 *
 *   npm run matching:run
 */
import "dotenv/config";
import { db } from "@/lib/db";
import { refreshProducts } from "@/lib/feeds/aggregate";
import { notifyCatalogChanged } from "@/lib/feeds/revalidate";
import { matchOffers } from "@/lib/matching/engine";

async function main() {
  const r = await matchOffers({ rescore: true });
  await refreshProducts(r.touched);
  console.log(`Checked ${r.processed} offers: ${r.auto} matched automatically, ${r.review} need review, ${r.none} without a good match.`);
  if (r.auto) await notifyCatalogChanged();
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
