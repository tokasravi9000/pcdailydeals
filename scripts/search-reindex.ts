/**
 * Rebuilds the Meilisearch index from the database (settings + every published product).
 * Safe to run at any time; search keeps working while it runs.
 *
 *   npm run search:reindex
 */
import "dotenv/config";
import { db } from "@/lib/db";
import { reindexAll } from "@/lib/search/sync";

async function main() {
  const started = Date.now();
  const r = await reindexAll();
  console.log(`Search index rebuilt: ${r.indexed} products in ${((Date.now() - started) / 1000).toFixed(1)}s.`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
