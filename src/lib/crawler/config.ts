import { z } from "zod";

/** Settings of a crawler source (stored in Source.config). */
export const crawlerConfigSchema = z.object({
  /** Product pages to check, one per offer. */
  urls: z.array(z.string()).default([]),
  /** Optional CSS selectors when a shop has no structured data (JSON-LD / microdata). */
  priceSelector: z.string().optional(),
  stockSelector: z.string().optional(),
  shippingSelector: z.string().optional(),
  titleSelector: z.string().optional(),
  /** Render pages in a browser (only for shops that show prices with JavaScript). */
  browser: z.boolean().default(false),
});
export type CrawlerConfig = z.infer<typeof crawlerConfigSchema>;

export function parseCrawlerConfig(json: unknown): CrawlerConfig {
  const r = crawlerConfigSchema.safeParse(json ?? {});
  return r.success ? r.data : crawlerConfigSchema.parse({});
}

/** The page limit per run and the minimum gap between two requests to one domain. */
export const CRAWL_LIMITS = {
  /** RFC-friendly default: one request every 10 seconds per domain, at most. */
  minDelayMs: 10_000,
  /** In development (FEED_ALLOW_PRIVATE_URLS=true) local test pages may go faster. */
  devMinDelayMs: 1_000,
  maxUrlsPerSource: 2_000,
  /** robots.txt is fetched again after a day. */
  robotsMaxAgeMs: 24 * 3_600_000,
};

/** "Shop.in" → "shop.in"; keeps a port ("localhost:4010"). Null when not a host name. */
export function normalizeDomain(input: string): string | null {
  const s = input.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  return (/^[a-z0-9.-]+(:\d{1,5})?$/.test(s) && s.includes(".")) || /^localhost(:\d{1,5})?$/.test(s) || /^127\.0\.0\.1(:\d{1,5})?$/.test(s) ? s : null;
}
