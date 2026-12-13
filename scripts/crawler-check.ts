/**
 * Shows what the crawler sees on a product page, without saving anything.
 * Run it on the server to find out why a page gives "No price found".
 *
 *   npm run crawler:check                 every link in Admin → Shop pages
 *   npm run crawler:check -- <url>        one page
 */
import "dotenv/config";
import { db } from "@/lib/db";
import { extractOffer, isBlockPage } from "@/lib/crawler/extract";
import { fetchPage } from "@/lib/crawler/fetch";

const rupees = (paise: number | null) => (paise === null ? "none" : `₹${(paise / 100).toLocaleString("en-IN")}`);

async function check(label: string, start: string) {
  console.log(`\n${label}\n  ${start.slice(0, 140)}`);
  let url = new URL(start);
  for (let hop = 0; hop <= 5; hop++) {
    const res = await fetchPage(url);
    if (res.location) {
      url = new URL(res.location, url);
      console.log(`  → redirect (HTTP ${res.status}) to ${url.toString().slice(0, 120)}`);
      continue;
    }
    const x = extractOffer(res.body);
    console.log(`  HTTP ${res.status} · ${Math.round(res.body.length / 1024)} KB · robot check: ${isBlockPage(res.body) ? "YES" : "no"}`);
    console.log(`  price: ${rupees(x.price)}${x.via ? ` (from ${x.via})` : ""} · stock: ${x.stock} · title: ${x.title?.slice(0, 70) ?? "none"}`);
    return;
  }
  console.log("  too many redirects");
}

async function main() {
  const one = process.argv[2];
  if (one) return check("Page", one);
  const links = await db.productShopLink.findMany({
    orderBy: [{ shop: { name: "asc" } }, { createdAt: "asc" }],
    select: { url: true, shop: { select: { name: true } }, product: { select: { name: true } } },
  });
  if (!links.length) console.log("No links yet in Admin → Shop pages.");
  for (const l of links) {
    try {
      await check(`${l.shop.name} — ${l.product.name}`, l.url);
    } catch (e) {
      console.log(`  failed: ${e instanceof Error ? e.message : e}`);
    }
    await new Promise((r) => setTimeout(r, 3000)); // be polite to the shops
  }
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
