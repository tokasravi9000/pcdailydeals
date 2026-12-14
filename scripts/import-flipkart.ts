/**
 * Flipkart Affiliate API import from the command line.
 *
 *   npm run flipkart:import                                 your products: refresh linked offers, search the rest
 *   npm run flipkart:import -- --limit 20 --dry-run         fetch + map + print, no database writes
 *   npm run flipkart:import -- --category laptops --limit 50 --dry-run
 *   npm run flipkart:import -- --category laptops --delta   changed products only
 *   npm run flipkart:import -- --limit 5 --dry-run --save-fixture tests/fixtures/flipkart/new.json
 *
 * Options: --category <name> (repeat or comma-separate; switches to category feeds), --limit N,
 * --dry-run, --delta, --save-fixture <file> (raw responses, affiliate ID and signatures removed).
 */
import "dotenv/config";
import { writeFileSync } from "node:fs";
import { db } from "@/lib/db";
import { getFlipkartCredentials } from "@/lib/sources/flipkart/credentials";
import { notifyCatalogChanged } from "@/lib/feeds/revalidate";
import { FlipkartClient } from "@/lib/sources/flipkart/client";
import { ensureFlipkartSource, flipkartRows, parseFlipkartConfig, runFlipkart, type FlipkartRunOptions, type FlipkartStats } from "@/lib/sources/flipkart/import";
import type { NormalizedOffer } from "@/lib/feeds/normalize";

function args() {
  const a = process.argv.slice(2);
  const categories: string[] = [];
  const out = { categories, limit: 0, dryRun: false, delta: false, fixture: "" };
  for (let i = 0; i < a.length; i++) {
    const k = a[i];
    if (k === "--category") categories.push(...(a[++i] ?? "").split(",").map((s) => s.trim()).filter(Boolean));
    else if (k === "--limit") out.limit = Number(a[++i]) || 0;
    else if (k === "--dry-run") out.dryRun = true;
    else if (k === "--delta") out.delta = true;
    else if (k === "--save-fixture") out.fixture = a[++i] ?? "";
    else throw new Error(`Unknown option ${k}. See the top of scripts/import-flipkart.ts.`);
  }
  return out;
}

const rupees = (p: number | null) => (p === null ? "—" : `₹${(p / 100).toLocaleString("en-IN")}`);

async function main() {
  const o = args();
  const keys = await getFlipkartCredentials();
  if (!keys) throw new Error("No Flipkart API keys: add them in the admin (Feeds & sources → Flipkart) or in .env.");
  const opts: FlipkartRunOptions = {
    ...(o.categories.length ? { mode: "categories", categories: o.categories } : {}),
    limit: o.limit || undefined,
    delta: o.delta,
  };

  if (!o.dryRun) {
    const source = await ensureFlipkartSource();
    console.log(`Importing into “${source.name}”${o.limit ? ` (limit ${o.limit})` : ""}…`);
    const s = await runFlipkart(source.id, opts);
    console.log(`${s.status}: ${s.message ?? ""}`);
    console.log(`read ${s.rowsRead} · new ${s.created} · updated ${s.updated} · unchanged ${s.unchanged} · errors ${s.failed} · duplicates ${s.duplicates} · out of stock ${s.vanished} · matched ${s.matched} · to review ${s.review}`);
    const run = await db.sourceRun.findUnique({ where: { id: s.runId }, select: { errors: true } });
    for (const e of ((run?.errors ?? []) as { row: number; message: string }[]).slice(0, 10)) console.log(`  #${e.row}: ${e.message}`);
    if (s.created || s.updated || s.vanished) await notifyCatalogChanged().catch(() => {});
    return;
  }

  // Dry run: same reading and mapping, nothing written.
  const saved: unknown[] = [];
  const id = keys.id;
  const client = new FlipkartClient({
    affiliateId: id,
    token: keys.token,
    fetchImpl: o.fixture
      ? async (input, init) => {
          const res = await fetch(input, init);
          const text = await res.clone().text();
          try {
            saved.push(JSON.parse(text.split(id).join("testaffid").replace(/sig=[0-9a-f]+/g, "sig=test").replace(/expiresAt=\d+/g, "expiresAt=1")));
          } catch {}
          return res;
        }
      : undefined,
  });
  const source = await db.source.findFirst({ where: { adapter: "flipkart-affiliate" }, select: { id: true, shopId: true, config: true } });
  const shop = source?.shopId ? { id: source.shopId } : await db.shop.findFirst({ where: { slug: "flipkart" }, select: { id: true } });
  const stats: FlipkartStats = { requests: 0, refreshed: 0, searched: 0, terms: 0, found: 0, gone: 0 };
  const out = { gone: [] as string[], stats, complete: false };
  const offers: NormalizedOffer[] = [];
  const errors: string[] = [];
  for await (const r of flipkartRows(client, { sourceId: source?.id ?? null, shopId: shop?.id ?? null }, parseFlipkartConfig(source?.config), opts, out)) {
    if ("offer" in r) offers.push(r.offer);
    else if ("error" in r) errors.push(r.error.message);
  }
  console.log(`DRY RUN — nothing written. ${offers.length} offers mapped, ${errors.length} errors, ${stats.requests || client.requests} requests.`);
  console.log(`refreshed ${stats.refreshed} · searched ${stats.searched} products · ${stats.terms} search terms · products returned ${stats.found} · gone ${stats.gone}\n`);
  for (const of of offers.slice(0, 5)) {
    console.log(`${of.externalId}  ${rupees(of.price)}  ship ${rupees(of.shipping)}  ${of.stock}  ${of.brand ?? "—"}`);
    console.log(`  ${of.title.slice(0, 100)}`);
    console.log(`  ${of.category ?? "—"} · ${of.url.slice(0, 90)}`);
  }
  if (offers.length > 5) console.log(`… and ${offers.length - 5} more`);
  for (const e of errors.slice(0, 5)) console.log(`  error: ${e}`);
  if (o.fixture) {
    writeFileSync(o.fixture, JSON.stringify(saved, null, 1));
    console.log(`\n${saved.length} raw responses saved to ${o.fixture} (affiliate ID and signatures removed).`);
  }
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
