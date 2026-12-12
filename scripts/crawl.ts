/**
 * Runs one crawler source now (the same as "Run now" in Admin → Crawler).
 *
 *   npm run crawler:run -- <source id>
 */
import "dotenv/config";
import { db } from "@/lib/db";
import { runCrawl } from "@/lib/crawler/run";
import { notifyCatalogChanged } from "@/lib/feeds/revalidate";

async function main() {
  const id = process.argv[2];
  if (!id) {
    const list = await db.source.findMany({ where: { type: "CRAWLER" }, select: { id: true, name: true } });
    console.log("Usage: npm run crawler:run -- <source id>\nCrawler sources:\n" + (list.map((s) => `  ${s.id}  ${s.name}`).join("\n") || "  (none yet: add one in Admin → Crawler)"));
    return;
  }
  const s = await runCrawl(id);
  const run = await db.sourceRun.findUnique({ where: { id: s.runId }, select: { errors: true } });
  console.log(`${s.status}: ${s.message ?? ""}`);
  console.log(`pages ${s.rowsRead} · new ${s.created} · updated ${s.updated} · unchanged ${s.unchanged} · problems ${s.failed} · removed ${s.vanished}`);
  for (const e of (run?.errors ?? []) as { row: number; field?: string; message: string }[]) console.log(`  #${e.row} [${e.field ?? ""}] ${e.message}`);
  if (s.created || s.updated || s.vanished) await notifyCatalogChanged();
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
