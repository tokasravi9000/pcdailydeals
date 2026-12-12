import { z } from "zod";
import { cleanUrl, urlKey } from "@/lib/feeds/normalize";
import { CRAWL_LIMITS, normalizeDomain } from "./config";

/**
 * Validation shared by the crawler admin forms (live, in the browser) and their server actions.
 * No server-only imports here.
 */

/** "https://www.Shop.in/p/1?x" → "www.shop.in". Keeps "www.": pages are matched to domains by exact host. */
export function cleanDomainInput(input: string) {
  return normalizeDomain(input.trim().replace(/[?#].*$/, "").replace(/\.$/, ""));
}

const MIN_DELAY_SEC = CRAWL_LIMITS.minDelayMs / 1000;

export const domainSchema = z.object({
  domain: z.string().transform((v, ctx) => {
    const d = cleanDomainInput(v);
    if (!d) {
      ctx.addIssue({ code: "custom", message: "Enter a host name such as shopname.in (an address like https://shopname.in/p/1 works too)." });
      return z.NEVER;
    }
    return d;
  }),
  delaySec: z.coerce.number().int("Whole seconds only.").min(MIN_DELAY_SEC, `At least ${MIN_DELAY_SEC} seconds.`).max(3600, "At most 3600 seconds."),
  maxPages: z.coerce.number().int("Whole number only.").min(1, "At least 1.").max(CRAWL_LIMITS.maxUrlsPerSource, `At most ${CRAWL_LIMITS.maxUrlsPerSource}.`),
  notes: z.string().max(1000, "At most 1000 characters."),
  crawlAllowed: z.boolean(),
  termsChecked: z.boolean(),
});
export type DomainInput = z.input<typeof domainSchema>;

/** A new domain always needs the terms box; an edit needs it only when crawling is switched on. */
export function termsRequired(editing: boolean, crawlAllowed: boolean) {
  return !editing || crawlAllowed;
}
export const TERMS_ERROR = "Confirm that you checked the shop's terms of use.";

/** Crawler schedules offered in the form (India time). Other cron values from older crawlers stay as "Custom". */
export const CRAWLER_SCHEDULES = [
  { value: "", label: "None (run by hand)" },
  { value: "0 */6 * * *", label: "Every 6 hours" },
  { value: "0 */12 * * *", label: "Every 12 hours" },
  { value: "0 3 * * *", label: "Daily (03:00)" },
] as const;

const selector = z.string().max(300, "At most 300 characters.");
export const crawlerSchema = z.object({
  name: z.string().trim().min(2, "Enter a name.").max(80, "At most 80 characters."),
  shopId: z.string().min(1, "Choose the shop these pages belong to."),
  priceSelector: selector,
  stockSelector: selector,
  shippingSelector: selector,
  titleSelector: selector,
});

export type UrlLine = {
  line: number;
  text: string;
  status: "ok" | "duplicate" | "not-url" | "not-allowed";
  host?: string;
};

export const URL_PROBLEM: Record<Exclude<UrlLine["status"], "ok">, string> = {
  duplicate: "duplicate, removed",
  "not-url": "not a URL",
  "not-allowed": "domain not allowed",
};

/**
 * Checks the "Product pages" box line by line: each must be an http(s) address on an allowed
 * domain. Duplicates (same page, ignoring tracking parameters) are dropped from `urls`.
 */
export function checkUrlLines(text: string, allowedHosts: ReadonlySet<string>) {
  const lines: UrlLine[] = [];
  const urls: string[] = [];
  const seen = new Set<string>();
  text.split(/\r?\n/).forEach((raw, i) => {
    const t = raw.trim();
    if (!t) return;
    const clean = cleanUrl(t);
    if (!clean) return lines.push({ line: i + 1, text: t, status: "not-url" });
    const host = new URL(clean).host;
    if (!allowedHosts.has(host)) return lines.push({ line: i + 1, text: t, status: "not-allowed", host });
    const key = urlKey(clean);
    if (seen.has(key)) return lines.push({ line: i + 1, text: t, status: "duplicate", host });
    seen.add(key);
    urls.push(clean);
    lines.push({ line: i + 1, text: t, status: "ok", host });
  });
  const problems = lines.filter((l) => l.status === "not-url" || l.status === "not-allowed");
  return { urls, lines, problems, duplicates: lines.filter((l) => l.status === "duplicate").length };
}

/** Pages of a run are read one domain after the other, each at its own pace. */
export function estimateRun(urls: string[], delaySecByHost: ReadonlyMap<string, number>) {
  const perHost = new Map<string, number>();
  for (const u of urls) {
    const h = new URL(u).host;
    perHost.set(h, (perHost.get(h) ?? 0) + 1);
  }
  let seconds = 0;
  const delays: number[] = [];
  for (const [h, n] of perHost) {
    const d = delaySecByHost.get(h) ?? MIN_DELAY_SEC;
    delays.push(d);
    seconds += n * d;
  }
  return { seconds, minDelay: delays.length ? Math.min(...delays) : MIN_DELAY_SEC, maxDelay: delays.length ? Math.max(...delays) : MIN_DELAY_SEC };
}

/** Plain-language fix for each kind of page problem a run reports (RowError.field). */
export const PROBLEM_HELP: Record<string, { title: string; fix: string }> = {
  robots: { title: "Blocked by robots.txt", fix: "The shop does not allow this page. Remove it." },
  "robots-unreadable": { title: "robots.txt could not be read", fix: "Nothing on the domain is crawled until it can. Check the address and press “Check robots.txt now” in step 1, then run again." },
  domain: { title: "Domain not allowed", fix: "Allow the domain in step 1." },
  price: { title: "Price not found", fix: "Add a Price selector in Advanced: selectors." },
  fetch: { title: "Page could not be loaded", fix: "Open the address in a browser. If it works there, try again later; a redirect to another domain is never followed." },
  gone: { title: "Page gone (404)", fix: "Offer was marked out of stock." },
  url: { title: "Not a valid address", fix: "Fix or remove the line in step 2." },
  duplicate: { title: "Skipped as duplicate", fix: "The same page is listed twice or comes from another source of this shop. You can remove it." },
};
export const OTHER_PROBLEM = { title: "Other problems", fix: "Read the message; run again after fixing it." };
