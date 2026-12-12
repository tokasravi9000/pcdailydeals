/**
 * Runs one feed import from the command line, without Redis or the web app.
 *
 *   npm run feeds:import -- <source id or exact source name>
 *   npm run feeds:import -- --list
 */
import "dotenv/config";
import { db } from "@/lib/db";
import { runImport } from "@/lib/feeds/import";
import { notifyCatalogChanged } from "@/lib/feeds/revalidate";

async function main() {
  const arg = process.argv.slice(2).join(" ").trim();
  if (!arg || arg === "--list") {
    const sources = await db.source.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, type: true, enabled: true } });
    for (const s of sources) console.log(`${s.id}  ${s.type.padEnd(9)} ${s.enabled ? "on " : "off"}  ${s.name}`);
    if (!arg) console.log("\nUsage: npm run feeds:import -- <source id or name>");
    return;
  }
  const source = await db.source.findFirst({ where: { OR: [{ id: arg }, { name: arg }] }, select: { id: true, name: true } });
  if (!source) throw new Error(`No source with id or name "${arg}". Use --list.`);
  console.log(`Importing "${source.name}"…`);
  const s = await runImport(source.id);
  console.log(s);
  if (s.created || s.updated || s.vanished) await notifyCatalogChanged();
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
