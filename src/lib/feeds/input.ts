import "server-only";
import { createReadStream } from "node:fs";
import { mkdir, stat } from "node:fs/promises";
import http from "node:http";
import https from "node:https";
import { isIP, type LookupFunction } from "node:net";
import dns from "node:dns";
import path from "node:path";
import { Readable } from "node:stream";
import { createGunzip } from "node:zlib";
import { env } from "@/lib/env";
import type { FeedConfig } from "./config";

export const FEEDS_DIR = path.resolve(process.cwd(), env.FEEDS_DIR);
const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 60_000;
const USER_AGENT = "PCdailydealsFeedImporter/1.0 (+https://pcdailydeals.com)";

export class FeedInputError extends Error {}

export async function ensureFeedsDir() {
  await mkdir(FEEDS_DIR, { recursive: true });
  return FEEDS_DIR;
}

/** Path of an uploaded feed; refuses anything that would leave FEEDS_DIR. */
export function feedFilePath(file: string) {
  const full = path.resolve(FEEDS_DIR, file);
  if (!full.startsWith(FEEDS_DIR + path.sep)) throw new FeedInputError("Invalid feed file name.");
  return full;
}

/** "{env:CUELINKS_FEED_KEY}" → value of that environment variable. Secrets stay out of the database. */
export function expandEnv(url: string) {
  return url.replace(/\{env:([A-Z0-9_]+)\}/g, (_, name: string) => {
    const v = process.env[name];
    if (!v) throw new FeedInputError(`Environment variable ${name} (used in the feed URL) is not set.`);
    return encodeURIComponent(v);
  });
}

// ───────────── SSRF guard: no requests to the server itself or private networks ─────────────

export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224
    );
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith("::ffff:")) return isPrivateAddress(v6.slice(7));
  return v6 === "::" || v6 === "::1" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe8") || v6.startsWith("fe9") ||
    v6.startsWith("fea") || v6.startsWith("feb") || v6.startsWith("ff");
}

/** DNS lookup that refuses private addresses, used for the actual connection (no DNS-rebinding gap). */
export const guardedLookup: LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 0);
    const list = addresses as unknown as dns.LookupAddress[];
    const bad = list.find((a) => isPrivateAddress(a.address));
    if (bad && !env.FEED_ALLOW_PRIVATE_URLS) {
      return callback(new FeedInputError(`${hostname} resolves to a private address (${bad.address}); only public servers can be fetched.`), "", 0);
    }
    if (options.all) return callback(null, list as never);
    callback(null, list[0].address, list[0].family);
  });
};

function request(url: URL, redirects = 0): Promise<http.IncomingMessage> {
  return new Promise((resolve, reject) => {
    if (url.protocol !== "https:" && url.protocol !== "http:") return reject(new FeedInputError("Only http and https feed URLs are allowed."));
    if (url.username || url.password) return reject(new FeedInputError("Put credentials in {env:…} query parameters, not user:pass@ in the URL."));
    if (isIP(url.hostname.replace(/^\[|\]$/g, "")) && isPrivateAddress(url.hostname.replace(/^\[|\]$/g, "")) && !env.FEED_ALLOW_PRIVATE_URLS) {
      return reject(new FeedInputError("Feed URLs must point to a public server."));
    }
    const lib = url.protocol === "https:" ? https : http;
    const req = lib.get(
      url,
      {
        lookup: guardedLookup,
        timeout: TIMEOUT_MS,
        headers: { "user-agent": USER_AGENT, accept: "*/*", "accept-encoding": "gzip" },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          if (redirects >= MAX_REDIRECTS) return reject(new FeedInputError("Too many redirects."));
          return resolve(request(new URL(res.headers.location, url), redirects + 1));
        }
        if (status !== 200) {
          res.resume();
          return reject(new FeedInputError(`The feed server answered HTTP ${status}.`));
        }
        resolve(res);
      },
    );
    req.on("timeout", () => req.destroy(new FeedInputError("The feed server did not answer within 60 seconds.")));
    req.on("error", reject);
  });
}

/** Gunzips when the data starts with the gzip magic bytes (1f 8b), whatever the headers say. */
async function maybeGunzip(source: Readable): Promise<Readable> {
  const it = source[Symbol.asyncIterator]();
  const first = await it.next();
  if (first.done) return Readable.from([]);
  const chunk = Buffer.isBuffer(first.value) ? first.value : Buffer.from(first.value);
  const rest = Readable.from(
    (async function* () {
      yield chunk;
      for (let r = await it.next(); !r.done; r = await it.next()) yield r.value;
    })(),
    { objectMode: false },
  );
  rest.on("close", () => source.destroy());
  if (chunk[0] === 0x1f && chunk[1] === 0x8b) return rest.pipe(createGunzip());
  return rest;
}

/** Opens the feed (uploaded file or URL) as a byte stream. Caller must consume or destroy it. */
export async function openFeed(config: FeedConfig): Promise<Readable> {
  if (config.file) {
    const full = feedFilePath(config.file);
    await stat(full).catch(() => {
      throw new FeedInputError("The uploaded feed file is missing. Upload it again.");
    });
    return maybeGunzip(createReadStream(full));
  }
  if (config.url) {
    let url: URL;
    try {
      url = new URL(expandEnv(config.url));
    } catch (e) {
      if (e instanceof FeedInputError) throw e;
      throw new FeedInputError("The feed URL is not valid.");
    }
    const res = await request(url);
    const decoded = res.headers["content-encoding"] === "gzip" ? res.pipe(createGunzip()) : res;
    return maybeGunzip(decoded);
  }
  throw new FeedInputError("Upload a feed file or enter a feed URL first.");
}
