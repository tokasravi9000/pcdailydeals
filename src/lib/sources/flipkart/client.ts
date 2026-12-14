import { z } from "zod";

/**
 * Flipkart Affiliate API client. No database, no env: give it the credentials (and, in
 * tests, a fake fetch). Field names checked against real responses on 13 Dec 2026
 * (tests/fixtures/flipkart). The token is sent as a header and never logged or thrown.
 */

const API = "https://affiliate-api.flipkart.net/affiliate";
const VARIANT = "v1.1.0";

const money = z.object({ amount: z.number(), currency: z.string().optional() }).nullish();

export const flipkartProductSchema = z.object({
  productBaseInfoV1: z.object({
    productId: z.string().min(1),
    title: z.string().default(""),
    productBrand: z.string().nullish(),
    productUrl: z.string().nullish(),
    imageUrls: z.record(z.string(), z.string()).nullish(),
    maximumRetailPrice: money,
    flipkartSellingPrice: money,
    flipkartSpecialPrice: money,
    inStock: z.boolean().nullish(),
    categoryPath: z.string().nullish(),
    attributes: z.record(z.string(), z.unknown()).nullish(),
  }),
  productShippingInfoV1: z
    .object({
      shippingCharges: money,
      estimatedDeliveryTime: z.string().nullish(),
      sellerName: z.string().nullish(),
    })
    .nullish(),
  categorySpecificInfoV1: z.unknown().optional(),
});
export type FlipkartProduct = z.infer<typeof flipkartProductSchema>;

const listingSchema = z.object({
  apiGroups: z.object({
    affiliate: z.object({
      apiListings: z.record(
        z.string(),
        z.object({ availableVariants: z.record(z.string(), z.object({ get: z.string().nullish(), deltaGet: z.string().nullish() })) }),
      ),
    }),
  }),
});

const pageSchema = z.object({
  products: z.array(z.unknown()).default([]),
  nextUrl: z.string().nullish(),
});

export type FlipkartCategory = { name: string; feedUrl: string | null; deltaUrl: string | null };

export class FlipkartError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

export type FlipkartClientOptions = {
  affiliateId: string;
  token: string;
  /** Requests per second, at most. Flipkart allows 20; we stay well below. */
  maxPerSecond?: number;
  timeoutMs?: number;
  retries?: number;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
};

/** Address without its query (feed URLs carry an expiring signature). */
const shortUrl = (url: string) => url.split("?")[0];

export class FlipkartClient {
  private last = 0;
  private readonly gap: number;
  private readonly fetchImpl: typeof fetch;
  private readonly sleep: (ms: number) => Promise<void>;
  /** Requests sent, for run statistics. */
  requests = 0;

  constructor(private readonly o: FlipkartClientOptions) {
    this.gap = 1000 / (o.maxPerSecond ?? 5);
    this.fetchImpl = o.fetchImpl ?? fetch;
    this.sleep = o.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  }

  /** GET with throttling, a timeout, and retries with backoff on 429, 5xx and network errors. */
  async get(url: string): Promise<unknown> {
    const retries = this.o.retries ?? 3;
    let lastError: FlipkartError | null = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (attempt > 0) await this.sleep(1000 * 2 ** (attempt - 1) + Math.floor(Math.random() * 250));
      const wait = this.last + this.gap - Date.now();
      if (wait > 0) await this.sleep(wait);
      this.last = Date.now();
      this.requests++;
      let res: Response;
      try {
        res = await this.fetchImpl(url, {
          headers: { "Fk-Affiliate-Id": this.o.affiliateId, "Fk-Affiliate-Token": this.o.token, Accept: "application/json" },
          signal: AbortSignal.timeout(this.o.timeoutMs ?? 30_000),
        });
      } catch (e) {
        lastError = new FlipkartError(`Flipkart did not answer (${shortUrl(url)}): ${e instanceof Error ? e.message : e}`);
        continue;
      }
      if (res.status === 429 || res.status >= 500) {
        lastError = new FlipkartError(`Flipkart answered HTTP ${res.status} for ${shortUrl(url)}${res.status >= 500 ? " (a problem on Flipkart's side)" : " (too many requests)"}.`, res.status);
        continue;
      }
      if (res.status === 401 || res.status === 403) throw new FlipkartError("Flipkart refused the affiliate ID or token (HTTP " + res.status + "). Check the API keys (Feeds & sources → Flipkart → API keys).", res.status);
      if (res.status === 404 || res.status === 204) throw new FlipkartError(`Not found on Flipkart (${shortUrl(url)}).`, res.status);
      if (!res.ok) throw new FlipkartError(`Flipkart answered HTTP ${res.status} for ${shortUrl(url)}.`, res.status);
      const text = await res.text();
      try {
        return JSON.parse(text);
      } catch {
        throw new FlipkartError(`Flipkart sent something that isn't JSON for ${shortUrl(url)}.`, res.status);
      }
    }
    throw lastError ?? new FlipkartError("Flipkart request failed.");
  }

  /** Categories with their v1.1.0 feed URLs. The URLs expire after ~10 hours: fetch the listing at the start of every run. */
  async listing(): Promise<FlipkartCategory[]> {
    const json = await this.get(`${API}/api/${encodeURIComponent(this.o.affiliateId)}.json`);
    const parsed = listingSchema.safeParse(json);
    if (!parsed.success) throw new FlipkartError("The Flipkart category list has an unexpected format.");
    return Object.entries(parsed.data.apiGroups.affiliate.apiListings)
      .map(([name, l]) => ({ name, feedUrl: l.availableVariants[VARIANT]?.get ?? null, deltaUrl: l.availableVariants[VARIANT]?.deltaGet ?? null }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Every page of a feed (up to 500 products each), following nextUrl. Invalid products are reported, not thrown. */
  async *feedPages(url: string): AsyncGenerator<{ products: FlipkartProduct[]; invalid: number }> {
    let next: string | null | undefined = url;
    const visited = new Set<string>();
    while (next && !visited.has(next)) {
      visited.add(next);
      const json = await this.get(next);
      const errorText = (json as { error?: unknown })?.error;
      if (typeof errorText === "string" && errorText) throw new FlipkartError(`Flipkart: ${errorText}.`);
      const page = pageSchema.parse(json);
      yield parseProducts(page.products);
      next = page.nextUrl;
    }
  }

  /** Keyword search; Flipkart returns at most 10 results. Relevance is weak: let the matcher decide. */
  async search(query: string, resultCount = 5): Promise<FlipkartProduct[]> {
    const q = new URLSearchParams({ query, resultCount: String(Math.min(10, Math.max(1, resultCount))) });
    const json = await this.get(`${API}/1.0/search.json?${q}`);
    return parseProducts(pageSchema.parse(json).products).products;
  }

  /** One product by its Flipkart ID (FSN); null when Flipkart no longer has it. */
  async product(id: string): Promise<FlipkartProduct | null> {
    try {
      const json = await this.get(`${API}/1.0/product.json?${new URLSearchParams({ id })}`);
      const parsed = flipkartProductSchema.safeParse(json);
      return parsed.success ? parsed.data : null;
    } catch (e) {
      if (e instanceof FlipkartError && (e.status === 404 || e.status === 204)) return null;
      throw e;
    }
  }
}

function parseProducts(raw: unknown[]) {
  const products: FlipkartProduct[] = [];
  let invalid = 0;
  for (const r of raw) {
    const p = flipkartProductSchema.safeParse(r);
    if (p.success) products.push(p.data);
    else invalid++;
  }
  return { products, invalid };
}
