/**
 * Adds simulated "Go to shop" clicks for the last 90 days, so Admin → Clicks & revenue has
 * something to show in development. Demo clicks are marked (visitorHash starts with "demo-").
 *
 *   npm run db:demo-clicks            add ~3,000 demo clicks
 *   npm run db:demo-clicks -- --clear remove all demo clicks again
 *
 * Never run this against the production database.
 */
import "dotenv/config";
import { db } from "@/lib/db";

const DAYS = 90;
let seed = 42;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to add demo clicks with NODE_ENV=production.");
  const cleared = await db.click.deleteMany({ where: { visitorHash: { startsWith: "demo-" } } });
  if (process.argv.includes("--clear")) {
    console.log(`Removed ${cleared.count} demo clicks.`);
    return;
  }
  const offers = await db.offer.findMany({
    where: { hidden: false, product: { status: "PUBLISHED" }, shop: { active: true } },
    select: { id: true, productId: true, shopId: true, total: true, product: { select: { slug: true, category: { select: { slug: true } } } } },
  });
  if (!offers.length) throw new Error("No published offers. Run npm run db:seed first.");
  // A few popular products get most clicks, like on a real site.
  const weights = offers.map((_, i) => 1 / (1 + (i % 17)));
  const sumW = weights.reduce((a, b) => a + b, 0);
  const pick = () => {
    let r = rand() * sumW;
    for (let i = 0; i < offers.length; i++) if ((r -= weights[i]) <= 0) return offers[i];
    return offers[offers.length - 1];
  };
  const rows = [];
  const now = Date.now();
  for (let d = DAYS - 1; d >= 0; d--) {
    const day = new Date(now - d * 86_400_000);
    const weekend = [0, 6].includes(day.getUTCDay());
    const n = Math.round((20 + (DAYS - d) * 0.25) * (weekend ? 1.4 : 1) * (0.7 + rand() * 0.6));
    for (let i = 0; i < n; i++) {
      const o = pick();
      const at = new Date(day.getTime() - rand() * 86_400_000);
      const bot = rand() < 0.04;
      rows.push({
        offerId: o.id, productId: o.productId, shopId: o.shopId, total: o.total, isBot: bot, createdAt: at,
        visitorHash: `demo-${Math.floor(rand() * 900)}-${at.toISOString().slice(0, 10)}`,
        pagePath: rand() < 0.8 && o.product ? `/${o.product.category.slug}/${o.product.slug}` : rand() < 0.5 ? "/deals" : "/search",
      });
    }
  }
  for (let i = 0; i < rows.length; i += 1000) await db.click.createMany({ data: rows.slice(i, i + 1000) });
  console.log(`Added ${rows.length} demo clicks over ${DAYS} days (${rows.filter((r) => r.isBot).length} marked as bots).`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
