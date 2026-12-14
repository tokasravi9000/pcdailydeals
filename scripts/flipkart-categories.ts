/**
 * Lists the Flipkart categories your affiliate account can read, marking the ones that fit PCdailydeals.
 *
 *   npm run flipkart:categories
 */
import "dotenv/config";
import { flipkartClient, PC_CATEGORIES } from "@/lib/sources/flipkart/import";

async function main() {
  const cats = await (await flipkartClient()).listing();
  const pc = new Set<string>(PC_CATEGORIES);
  console.log(`${cats.length} Flipkart categories (★ = fits PCdailydeals):\n`);
  for (const c of cats) console.log(`${pc.has(c.name) ? "★" : " "} ${c.name}${c.feedUrl ? "" : "  (no v1.1.0 feed)"}`);
  console.log(`\nUse one with: npm run flipkart:import -- --category ${PC_CATEGORIES[0]} --limit 20 --dry-run`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
