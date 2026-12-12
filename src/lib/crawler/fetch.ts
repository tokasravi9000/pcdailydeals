import "server-only";
import { createRequire } from "node:module";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";
import type { Readable } from "node:stream";
import { env } from "@/lib/env";
import { guardedLookup, isPrivateAddress } from "@/lib/feeds/input";
import { BOT_TOKEN } from "./robots";

/** Honest user agent: says who we are and where to read more (the /bot page). */
export const BOT_USER_AGENT = `${BOT_TOKEN}/1.0 (+${env.APP_URL}/bot)`;

const TIMEOUT_MS = 20_000;
/** Product pages are rarely bigger; anything larger is cut off (the price is near the top). */
const MAX_BYTES = 3 * 1024 * 1024;

export class FetchError extends Error {}

export type PageResponse = {
  status: number;
  /** Set for 3xx answers: the caller checks the target against the domain policy and robots.txt. */
  location: string | null;
  body: string;
  contentType: string;
};

/**
 * One GET request, without following redirects (each hop must pass the same checks).
 * Private and local addresses are refused unless FEED_ALLOW_PRIVATE_URLS=true (development).
 */
export function fetchPage(url: URL, accept = "text/html,application/xhtml+xml"): Promise<PageResponse> {
  return new Promise((resolve, reject) => {
    if (url.protocol !== "https:" && url.protocol !== "http:") return reject(new FetchError("Only http and https pages can be crawled."));
    const host = url.hostname.replace(/^\[|\]$/g, "");
    if (isIP(host) && isPrivateAddress(host) && !env.FEED_ALLOW_PRIVATE_URLS) {
      return reject(new FetchError("Private and local addresses can't be crawled."));
    }
    const lib = url.protocol === "https:" ? https : http;
    const req = lib.get(
      url,
      {
        lookup: guardedLookup,
        timeout: TIMEOUT_MS,
        headers: {
          "user-agent": BOT_USER_AGENT,
          accept,
          "accept-language": "en-IN,en;q=0.8",
          "accept-encoding": "gzip, deflate, br",
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const location = status >= 300 && status < 400 ? (res.headers.location ?? null) : null;
        if (location || status >= 400) {
          res.resume();
          return resolve({ status, location, body: "", contentType: String(res.headers["content-type"] ?? "") });
        }
        const enc = String(res.headers["content-encoding"] ?? "").toLowerCase();
        let stream: Readable = res;
        if (enc === "gzip") stream = res.pipe(createGunzip());
        else if (enc === "deflate") stream = res.pipe(createInflate());
        else if (enc === "br") stream = res.pipe(createBrotliDecompress());
        const chunks: Buffer[] = [];
        let size = 0;
        stream.on("data", (c: Buffer) => {
          size += c.length;
          if (size > MAX_BYTES) {
            stream.destroy();
            res.destroy();
            return resolve({ status, location: null, body: Buffer.concat(chunks).toString("utf8"), contentType: String(res.headers["content-type"] ?? "") });
          }
          chunks.push(c);
        });
        stream.on("end", () => resolve({ status, location: null, body: Buffer.concat(chunks).toString("utf8"), contentType: String(res.headers["content-type"] ?? "") }));
        stream.on("error", (e) => reject(new FetchError(`Reading the page failed: ${e.message}`)));
      },
    );
    req.on("timeout", () => req.destroy(new FetchError(`No answer within ${TIMEOUT_MS / 1000} seconds.`)));
    req.on("error", (e) => reject(e instanceof FetchError ? e : new FetchError(e.message)));
  });
}

type BrowserPage = { close(): Promise<void>; content(): Promise<string>; goto(u: string, o: object): Promise<{ status(): number } | null>; route(p: string, h: (r: { request(): { resourceType(): string }; abort(): Promise<void>; continue(): Promise<void> }) => unknown): Promise<void> };
type Browser = { newPage(o: object): Promise<BrowserPage>; close(): Promise<void> };

/** Whether Playwright is installed in this project (checked from the project folder). */
export function hasPlaywright() {
  try {
    createRequire(`${process.cwd()}/package.json`).resolve("playwright");
    return true;
  } catch {
    return false;
  }
}

/**
 * Pages that only show the price after JavaScript runs need a real browser. Playwright is
 * optional: install it only on servers that crawl such shops
 * (npm install playwright && npx playwright install chromium).
 */
export async function openBrowser(): Promise<Browser> {
  const name = "playwright";
  let mod: { chromium: { launch(o: object): Promise<Browser> } };
  try {
    mod = (await import(/* webpackIgnore: true */ name)) as typeof mod;
  } catch {
    throw new FetchError("This crawler needs a browser, but Playwright is not installed. Run: npm install playwright && npx playwright install chromium");
  }
  return mod.chromium.launch({ headless: true });
}

/** Renders a page in the browser (images, fonts and media are not downloaded). */
export async function renderPage(browser: Browser, url: URL): Promise<PageResponse> {
  const page = await browser.newPage({ userAgent: BOT_USER_AGENT, locale: "en-IN" });
  try {
    await page.route("**/*", (r) => (["image", "font", "media"].includes(r.request().resourceType()) ? r.abort() : r.continue()));
    const res = await page.goto(url.toString(), { waitUntil: "networkidle", timeout: 30_000 });
    return { status: res?.status() ?? 0, location: null, body: await page.content(), contentType: "text/html" };
  } finally {
    await page.close();
  }
}
