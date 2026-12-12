import "server-only";
import { db } from "@/lib/db";
import { CRAWL_LIMITS } from "./config";
import { FetchError, fetchPage } from "./fetch";
import { ALLOW_ALL, DISALLOW_ALL, parseRobots, type Robots } from "./robots";

export type RobotsState = { robots: Robots; status: "ok" | "missing" | "unreachable"; detail: string; fetchedAt: Date | null };

/**
 * robots.txt of a domain, cached in DomainPolicy for a day.
 *  - 200: its rules
 *  - 4xx: there is none → everything allowed (RFC 9309)
 *  - 5xx, network error: everything disallowed for this run, retried next time
 */
export async function loadRobots(domain: string, protocol: "http:" | "https:", force = false): Promise<RobotsState> {
  const policy = await db.domainPolicy.findUnique({ where: { domain }, select: { robotsTxt: true, robotsFetchedAt: true } });
  const fresh = policy?.robotsFetchedAt && Date.now() - policy.robotsFetchedAt.getTime() < CRAWL_LIMITS.robotsMaxAgeMs;
  if (!force && fresh && policy.robotsTxt !== null) {
    return policy.robotsTxt === ""
      ? { robots: ALLOW_ALL, status: "missing", detail: "No robots.txt (everything allowed)", fetchedAt: policy.robotsFetchedAt }
      : { robots: parseRobots(policy.robotsTxt), status: "ok", detail: "robots.txt cached", fetchedAt: policy.robotsFetchedAt };
  }

  let url = new URL(`${protocol}//${domain}/robots.txt`);
  try {
    for (let hop = 0; hop < 5; hop++) {
      const res = await fetchPage(url, "text/plain,*/*");
      if (res.location) {
        url = new URL(res.location, url);
        continue;
      }
      const now = new Date();
      if (res.status >= 200 && res.status < 300) {
        const text = res.body.slice(0, 500_000); // RFC: at least 500 KiB must be parsed
        await db.domainPolicy.update({ where: { domain }, data: { robotsTxt: text, robotsFetchedAt: now } }).catch(() => {});
        return { robots: parseRobots(text), status: "ok", detail: `robots.txt read (HTTP ${res.status})`, fetchedAt: now };
      }
      if (res.status >= 400 && res.status < 500) {
        await db.domainPolicy.update({ where: { domain }, data: { robotsTxt: "", robotsFetchedAt: now } }).catch(() => {});
        return { robots: ALLOW_ALL, status: "missing", detail: `No robots.txt (HTTP ${res.status}), everything allowed`, fetchedAt: now };
      }
      return { robots: DISALLOW_ALL, status: "unreachable", detail: `robots.txt answered HTTP ${res.status}: nothing is crawled until it works`, fetchedAt: null };
    }
    return { robots: DISALLOW_ALL, status: "unreachable", detail: "robots.txt redirects too often: nothing is crawled", fetchedAt: null };
  } catch (e) {
    const msg = e instanceof FetchError || e instanceof Error ? e.message : String(e);
    return { robots: DISALLOW_ALL, status: "unreachable", detail: `robots.txt unreachable (${msg}): nothing is crawled`, fetchedAt: null };
  }
}
