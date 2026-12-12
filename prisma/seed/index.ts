/**
 * Demo data: 6 categories (+3 groups) with spec templates, brands, 8 fake shops (3 feed-only),
 * 50 products, ~180 offers and 365 days of price history. Also creates/updates the
 * first admin from ADMIN_EMAIL / ADMIN_PASSWORD.
 *
 *   npm run db:seed
 *
 * Re-running is safe: catalogue data is wiped and rebuilt; users are kept.
 */
import "dotenv/config";
import { hash } from "@node-rs/argon2";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import type { StockStatus } from "../../src/generated/prisma/enums";
import { categories, groups } from "./categories";
import { brands, products, type SeedProduct } from "./products";
import { shops, type SeedShop } from "./shops";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

const DAYS = 365;
const DAY_MS = 86_400_000;

// ── helpers ─────────────────────────────────────────────

/** Deterministic PRNG so every seed run produces the same history. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261208);
const between = (min: number, max: number) => min + rand() * (max - min);

export function slugify(s: string) {
  return s
    .toLowerCase()
    .replace(/["'’]/g, "")
    .replace(/\+/g, " plus ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Normalised title tokens for the matcher (phase 3 refines this). */
function matchTitle(s: string) {
  return slugify(s).split("-").filter(Boolean).join(" ");
}

/** Shop-style rupee price: ₹12,999 / ₹1,399 / ₹499. Returns paise. */
function shopPrice(rupees: number) {
  const r = rupees >= 1000 ? Math.round(rupees / 100) * 100 - 1 : Math.round(rupees / 10) * 10 - 1;
  return Math.max(r, 99) * 100;
}

/** Fake but checksum-valid EAN-13 in the 200–299 "in-store" range, so it never collides with a real product. */
function fakeEan(n: number) {
  const body = `2${String(26_000_000_000 + n).padStart(11, "0")}`.slice(0, 12);
  const sum = body.split("").reduce((acc, d, i) => acc + Number(d) * (i % 2 === 0 ? 1 : 3), 0);
  return body + ((10 - (sum % 10)) % 10);
}

function shippingFor(shop: SeedShop, pricePaise: number) {
  if (shop.freeShippingFrom === null) return 0;
  return pricePaise >= shop.freeShippingFrom * 100 ? 0 : shop.shippingFee * 100;
}

const startOfTodayUtc = () => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
};

// ── price simulation ────────────────────────────────────

/** Market price for a product on day i (0 = a year ago, DAYS-1 = today), before shop markup. */
function marketCurve(p: SeedProduct) {
  // Prices drift down over the year (newer hardware drops more), with a few sale windows.
  const startPremium = p.digital ? between(0.0, 0.05) : between(0.06, 0.18);
  const sales: { from: number; to: number; cut: number }[] = [];
  const saleCount = 4 + Math.floor(rand() * 4);
  for (let s = 0; s < saleCount; s++) {
    const from = Math.floor(rand() * (DAYS - 10));
    sales.push({ from, to: from + 2 + Math.floor(rand() * 5), cut: between(0.05, 0.14) });
  }
  // Make roughly a third of products have a fresh drop in the last week, so "deals" have data.
  if (rand() < 0.35) sales.push({ from: DAYS - 1 - Math.floor(rand() * 6), to: DAYS + 5, cut: between(0.06, 0.16) });

  return (i: number) => {
    const t = i / (DAYS - 1);
    let price = p.price * (1 + startPremium * (1 - t));
    for (const s of sales) if (i >= s.from && i <= s.to) price *= 1 - s.cut;
    return price;
  };
}

type OfferPlan = {
  shop: SeedShop;
  factor: number;
  changeEvery: number;
  outOfStock: { from: number; to: number }[];
};

function planOffers(p: SeedProduct): OfferPlan[] {
  const eligible = shops.filter((s) => (p.digital ? s.sellsDigital : s.sellsHardware));
  // Hardware: 3–4 of the 4 hardware shops. Digital: all 3 digital sellers.
  const chosen = p.digital ? eligible : eligible.filter((_, i) => i < 3 || rand() < 0.6);
  return chosen.map((shop) => {
    let factor = shop.priceLevel * between(0.97, 1.05);
    // Key marketplaces sell perpetual licences far below retail (that's the risk/price trade-off).
    if (shop.kind === "MARKETPLACE") {
      factor = p.specs.duration === "Lifetime" ? between(0.12, 0.2) : between(0.72, 0.85);
    }
    const outOfStock: OfferPlan["outOfStock"] = [];
    if (!p.digital && rand() < 0.5) {
      const from = Math.floor(rand() * (DAYS - 30));
      outOfStock.push({ from, to: from + 5 + Math.floor(rand() * 20) });
    }
    // A few offers are out of stock right now.
    if (!p.digital && rand() < 0.12) outOfStock.push({ from: DAYS - 3, to: DAYS + 1 });
    return { shop, factor, changeEvery: 2 + Math.floor(rand() * 8), outOfStock };
  });
}

// ── main ────────────────────────────────────────────────

async function wipeCatalogue() {
  // Order matters because of foreign keys. Users, accounts and tokens are kept.
  await db.click.deleteMany();
  await db.deal.deleteMany();
  await db.priceAlert.deleteMany();
  await db.savedProduct.deleteMany();
  await db.buildItem.deleteMany();
  await db.offerPriceChange.deleteMany();
  await db.matchCandidate.deleteMany();
  await db.offer.deleteMany();
  await db.sourceRun.deleteMany();
  await db.source.deleteMany();
  await db.productPriceDaily.deleteMany();
  await db.productIdentifier.deleteMany();
  await db.product.updateMany({ data: { mergedIntoId: null } });
  await db.product.deleteMany();
  await db.brand.deleteMany();
  await db.shop.deleteMany();
  await db.specField.deleteMany();
  await db.category.updateMany({ data: { parentId: null } });
  await db.category.deleteMany();
}

async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? "";
  if (!email) {
    console.warn("⚠  ADMIN_EMAIL is empty — no admin user created.");
    return;
  }
  if (password.length < 12) {
    console.warn("⚠  ADMIN_PASSWORD must be at least 12 characters — no admin user created.");
    return;
  }
  const passwordHash = await hash(password);
  await db.user.upsert({
    where: { email },
    create: { email, name: "Admin", role: "ADMIN", passwordHash, emailVerified: new Date() },
    update: { role: "ADMIN", passwordHash, tokenVersion: { increment: 1 } },
  });
  console.log(`✓ admin user: ${email}`);
}

async function main() {
  console.log("Seeding…");
  await wipeCatalogue();

  // Categories: 3 groups, 6 categories with spec templates.
  const groupIds = new Map<string, string>();
  for (const [i, g] of groups.entries()) {
    const row = await db.category.create({
      data: { slug: g.slug, name: g.name, icon: g.icon, sortOrder: i, isDigital: "isDigital" in g ? g.isDigital : false },
    });
    groupIds.set(g.slug, row.id);
  }
  const categoryIds = new Map<string, string>();
  for (const [i, c] of categories.entries()) {
    const row = await db.category.create({
      data: {
        slug: c.slug,
        name: c.name,
        shortName: c.shortName,
        parentId: groupIds.get(c.parent),
        icon: c.icon,
        intro: c.intro,
        isDigital: c.isDigital ?? false,
        sortOrder: i,
        metaTitle: `${c.name} price comparison in India`,
        metaDescription: c.intro,
        specFields: {
          create: c.fields.map((f, j) => ({
            key: f.key,
            label: f.label,
            group: f.group,
            type: f.type,
            unit: f.unit,
            options: f.options ?? [],
            filterable: f.filterable ?? true,
            matchKey: f.matchKey ?? false,
            showInCard: f.showInCard ?? false,
            required: f.required ?? false,
            sortOrder: j,
          })),
        },
      },
    });
    categoryIds.set(c.slug, row.id);
  }
  console.log(`✓ ${groups.length} groups, ${categories.length} categories with spec templates`);

  // Brands
  const brandIds = new Map<string, string>();
  for (const [name, aliases] of Object.entries(brands)) {
    const row = await db.brand.create({ data: { name, slug: slugify(name), aliases } });
    brandIds.set(name, row.id);
  }

  // Shops + one demo source each (every offer belongs to a source)
  const shopRows = new Map<string, { shopId: string; sourceId: string }>();
  for (const s of shops) {
    const shop = await db.shop.create({
      data: {
        slug: s.slug,
        name: s.name,
        websiteUrl: s.websiteUrl,
        logoUrl: `/shops/${s.slug}.svg`,
        kind: s.kind,
        digitalSellerType: s.digitalSellerType ?? null,
        city: s.city,
        rating: s.rating,
        ratingCount: s.ratingCount,
        ratingSource: "Demo data",
        description: s.description,
        defaultShipping: s.shippingFee * 100,
        freeShippingFrom: s.freeShippingFrom === null ? 0 : s.freeShippingFrom * 100,
        defaultDeliveryDays: s.deliveryDays,
        commissionRate: s.kind === "MARKETPLACE" ? 0.08 : 0.03,
        conversionRate: 0.025,
      },
    });
    if (s.demoOffers === false) continue;
    const source = await db.source.create({
      data: { name: `${s.name} — demo data`, type: "FEED_CSV", adapter: "seed", shopId: shop.id, enabled: false },
    });
    shopRows.set(s.slug, { shopId: shop.id, sourceId: source.id });
  }
  console.log(`✓ ${shops.length} shops`);

  const today = startOfTodayUtc();
  const dayDate = (i: number) => new Date(today.getTime() - (DAYS - 1 - i) * DAY_MS);
  const now = new Date();

  let offerCount = 0;
  let changeCount = 0;
  let dailyCount = 0;
  const usedSlugs = new Set<string>();

  for (const [n, p] of products.entries()) {
    let slug = slugify(p.name);
    while (usedSlugs.has(`${p.category}/${slug}`)) slug += "-2";
    usedSlugs.add(`${p.category}/${slug}`);

    const product = await db.product.create({
      data: {
        slug,
        name: p.name,
        model: p.model,
        matchTitle: matchTitle(p.name),
        specs: p.specs,
        categoryId: categoryIds.get(p.category)!,
        brandId: brandIds.get(p.brand),
        releasedAt: new Date(today.getTime() - between(60, 700) * DAY_MS),
        identifiers: p.digital ? undefined : { create: [{ type: "EAN", value: fakeEan(n + 1) }] },
      },
    });

    // Simulate each shop's offer day by day.
    const market = marketCurve(p);
    const plans = planOffers(p);
    const daily: { total: number; inStock: boolean; shopId: string }[][] = Array.from({ length: DAYS }, () => []);
    const changes: { offerId: string; price: number; shipping: number; total: number; stock: StockStatus; recordedAt: Date }[] = [];

    for (const plan of plans) {
      const { shopId, sourceId } = shopRows.get(plan.shop.slug)!;
      let price = 0;
      let stock: StockStatus = "IN_STOCK";
      let lastPrice = -1;
      let lastStock: StockStatus | null = null;
      let noise = 1;
      const history: { price: number; shipping: number; total: number; stock: StockStatus; day: number }[] = [];

      for (let i = 0; i < DAYS; i++) {
        if (i === 0 || i % plan.changeEvery === 0 || i === DAYS - 1) {
          noise = between(0.985, 1.02);
          price = shopPrice((market(i) * plan.factor * noise));
        }
        const oos = plan.outOfStock.some((w) => i >= w.from && i <= w.to);
        stock = oos ? "OUT_OF_STOCK" : !p.digital && rand() < 0.01 ? "LOW_STOCK" : "IN_STOCK";
        const shipping = shippingFor(plan.shop, price);
        const total = price + shipping;
        if (price !== lastPrice || stock !== lastStock) {
          history.push({ price, shipping, total, stock, day: i });
          lastPrice = price;
          lastStock = stock;
        }
        daily[i].push({ total, inStock: stock !== "OUT_OF_STOCK", shopId });
      }

      const last = history[history.length - 1];
      const offer = await db.offer.create({
        data: {
          sourceId,
          shopId,
          productId: product.id,
          externalId: `${plan.shop.slug}-${n + 1}`,
          title: p.name,
          brandRaw: p.brand,
          ean: p.digital ? null : fakeEan(n + 1),
          categoryRaw: p.category,
          sellerName: plan.shop.kind === "MARKETPLACE" ? `Seller ${1 + Math.floor(rand() * 40)}` : null,
          url: `${plan.shop.websiteUrl}/p/${slug}`,
          price: last.price,
          shipping: last.shipping,
          total: last.total,
          stock: last.stock,
          deliveryDays: plan.shop.deliveryDays,
          digitalRegion: p.digital ? (plan.shop.kind === "MARKETPLACE" ? "Global" : "India") : null,
          matchStatus: "AUTO_MATCHED",
          matchMethod: p.digital ? "TITLE" : "EAN",
          matchConfidence: p.digital ? 0.95 : 1,
          matchedAt: now,
          firstSeenAt: dayDate(0),
          lastSeenAt: new Date(now.getTime() - between(5, 240) * 60_000),
          priceChangedAt: dayDate(last.day),
        },
      });
      offerCount++;
      for (const h of history) {
        changes.push({
          offerId: offer.id,
          price: h.price,
          shipping: h.shipping,
          total: h.total,
          stock: h.stock,
          recordedAt: new Date(dayDate(h.day).getTime() + between(1, 20) * 3_600_000),
        });
      }
    }

    await db.offerPriceChange.createMany({ data: changes });
    changeCount += changes.length;

    // Daily lowest in-stock price → chart table.
    const dailyRows = daily
      .map((entries, i) => {
        const inStock = entries.filter((e) => e.inStock);
        if (!inStock.length) return null;
        const lowest = inStock.reduce((a, b) => (b.total < a.total ? b : a));
        return {
          productId: product.id,
          day: dayDate(i),
          lowestTotal: lowest.total,
          avgTotal: Math.round(inStock.reduce((s, e) => s + e.total, 0) / inStock.length),
          offerCount: inStock.length,
          lowestShopId: lowest.shopId,
        };
      })
      .filter((r) => r !== null);
    await db.productPriceDaily.createMany({ data: dailyRows });
    dailyCount += dailyRows.length;

    const todayEntries = daily[DAYS - 1];
    const inStockToday = todayEntries.filter((e) => e.inStock);
    const anyToday = inStockToday.length ? inStockToday : todayEntries;
    await db.product.update({
      where: { id: product.id },
      data: {
        lowestTotal: Math.min(...anyToday.map((e) => e.total)),
        lowestEver: Math.min(...dailyRows.map((r) => r.lowestTotal)),
        offerCount: todayEntries.length,
        inStockCount: inStockToday.length,
        pricesUpdatedAt: now,
      },
    });
  }
  console.log(`✓ ${products.length} products, ${offerCount} offers`);
  console.log(`✓ price history: ${changeCount} offer changes, ${dailyCount} daily rows`);

  await seedAdmin();
  console.log("Done.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
