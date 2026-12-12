import { formatINR } from "@/lib/money";

type Day = { day: Date; lowestTotal: number };

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export type PriceInsight = {
  current: number;
  avg90: number | null;
  vsAvg90: number | null; // fraction, negative = cheaper than average
  lowest365: { price: number; day: Date } | null;
  isLowest365: boolean;
  trend30: "down" | "up" | "flat" | null;
};

export function priceInsight(current: number | null, history: Day[]): PriceInsight | null {
  if (current === null || !history.length) return null;
  const last = history[history.length - 1].day.getTime();
  const within = (days: number) => history.filter((h) => h.day.getTime() > last - days * 86_400_000);
  const h90 = within(90);
  // Averages are shown in whole rupees.
  const avg90 = h90.length ? Math.round(h90.reduce((s, h) => s + h.lowestTotal, 0) / h90.length / 100) * 100 : null;
  const low = history.reduce((a, b) => (b.lowestTotal < a.lowestTotal ? b : a));
  const h30 = within(30);
  let trend30: PriceInsight["trend30"] = null;
  if (h30.length > 1) {
    const change = (h30[h30.length - 1].lowestTotal - h30[0].lowestTotal) / h30[0].lowestTotal;
    trend30 = change < -0.02 ? "down" : change > 0.02 ? "up" : "flat";
  }
  return {
    current,
    avg90,
    vsAvg90: avg90 ? (current - avg90) / avg90 : null,
    lowest365: { price: low.lowestTotal, day: low.day },
    isLowest365: current <= low.lowestTotal,
    trend30,
  };
}

/** Plain-language price summary, generated from our own data (useful for readers and search engines). */
export function priceSummary(name: string, shopCount: number, bestShop: string | null, i: PriceInsight): string[] {
  const out: string[] = [];
  out.push(
    `The lowest price for ${name} right now is ${formatINR(i.current)}${bestShop ? ` at ${bestShop}` : ""}, compared across ${shopCount} ${shopCount === 1 ? "shop" : "shops"} (GST and shipping included).`,
  );
  if (i.vsAvg90 !== null && i.avg90 !== null) {
    const pct = Math.round(Math.abs(i.vsAvg90) * 100);
    if (pct < 2) out.push(`That is close to its 90-day average of ${formatINR(i.avg90)}.`);
    else
      out.push(
        `That is ${pct}% ${i.vsAvg90 < 0 ? "below" : "above"} its 90-day average of ${formatINR(i.avg90)}${i.vsAvg90 < 0 ? " — a good time to buy" : " — it may be worth setting a price alert"}.`,
      );
  }
  if (i.lowest365) {
    out.push(
      i.isLowest365
        ? "This is the lowest price we have recorded in the past year."
        : `The lowest price in the past year was ${formatINR(i.lowest365.price)} on ${dateFmt.format(i.lowest365.day)}.`,
    );
  }
  if (i.trend30 === "down") out.push("Prices have been falling over the last 30 days.");
  if (i.trend30 === "up") out.push("Prices have been rising over the last 30 days.");
  return out;
}

type ListingLite = { name: string; brandName: string | null; lowestTotal: number | null; inStockCount: number; offerCount: number; avg30: number | null };

/**
 * Short text about a category, generated from its live prices: range, cheapest product, brands
 * and how many prices fell. Gives readers (and search engines) a summary that stays current.
 */
export function categorySummary(categoryName: string, products: ListingLite[]): string[] {
  const priced = products.filter((p) => p.lowestTotal !== null && p.inStockCount > 0);
  if (!priced.length) return [];
  const out: string[] = [];
  const cheapest = priced.reduce((a, b) => (b.lowestTotal! < a.lowestTotal! ? b : a));
  const dearest = priced.reduce((a, b) => (b.lowestTotal! > a.lowestTotal! ? b : a));
  out.push(
    priced.length === 1
      ? `In ${categoryName}, we compare prices for 1 product in stock right now, at ${formatINR(cheapest.lowestTotal!)}.`
      : `In ${categoryName}, we compare prices for ${priced.length} products in stock right now, from ${formatINR(cheapest.lowestTotal!)} to ${formatINR(dearest.lowestTotal!)} (GST and shipping included).`,
  );
  if (priced.length > 1) out.push(`The cheapest is ${cheapest.name} at ${formatINR(cheapest.lowestTotal!)}.`);

  const brands = new Map<string, number>();
  for (const p of priced) if (p.brandName) brands.set(p.brandName, (brands.get(p.brandName) ?? 0) + 1);
  const top = [...brands].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 4).map(([b]) => b);
  if (top.length > 1) out.push(`Brands with the most models: ${top.slice(0, -1).join(", ")} and ${top[top.length - 1]}.`);

  const below = priced.filter((p) => p.avg30 && p.lowestTotal! < p.avg30 * 0.98).length;
  out.push(
    below
      ? below === 1
        ? "1 of them costs less than its 30-day average price right now."
        : `${below} of them cost less than their 30-day average price right now.`
      : "None of them is clearly below its 30-day average price right now.",
  );
  const multi = priced.filter((p) => p.offerCount > 1).length;
  if (multi) out.push(`${multi} ${multi === 1 ? "is" : "are"} sold by more than one shop, so comparing can save you money.`);
  return out;
}
