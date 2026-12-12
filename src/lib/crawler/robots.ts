/**
 * robots.txt parser following RFC 9309 (the Robots Exclusion Protocol):
 *  - the group(s) naming our product token win; otherwise the "*" group(s)
 *  - the most specific (longest) matching rule decides; on a tie, Allow wins
 *  - "*" matches any characters, "$" anchors the end of the URL path
 *  - Crawl-delay (not in the RFC, but widely used) is honoured
 * Pure functions, no I/O.
 */

/** The name shops use in robots.txt to address our crawler. */
export const BOT_TOKEN = "PCdailydealsBot";

type Rule = { allow: boolean; pattern: string };
type Group = { agents: string[]; rules: Rule[]; crawlDelay: number | null };

export type Robots = {
  /** True when the path (with query string) may be fetched. */
  isAllowed(pathWithQuery: string): boolean;
  /** Seconds between requests asked for by the site, or null. */
  crawlDelay: number | null;
  /** Which group applied: our token, "*", or none (no rules for us = everything allowed). */
  matchedAgent: string | null;
};

export function parseRobots(text: string, token = BOT_TOKEN): Robots {
  const groups: Group[] = [];
  let current: Group | null = null;
  let lastWasAgent = false;

  for (const raw of text.split(/\r\n|\r|\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) continue;
    const idx = line.indexOf(":");
    if (idx < 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();

    if (key === "user-agent") {
      // Consecutive user-agent lines share one group.
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [], crawlDelay: null };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue; // rules before any user-agent line are ignored
    if (key === "allow" || key === "disallow") {
      // An empty Disallow means "nothing is disallowed".
      if (value === "") continue;
      current.rules.push({ allow: key === "allow", pattern: normalizePattern(value) });
    } else if (key === "crawl-delay") {
      const n = Number.parseFloat(value);
      if (Number.isFinite(n) && n >= 0) current.crawlDelay = n;
    }
  }

  const me = token.toLowerCase();
  // A group applies when its user-agent is our token (product token match, case-insensitive).
  let chosen = groups.filter((g) => g.agents.some((a) => a === me));
  let matchedAgent: string | null = chosen.length ? token : null;
  if (!chosen.length) {
    chosen = groups.filter((g) => g.agents.includes("*"));
    matchedAgent = chosen.length ? "*" : null;
  }
  const rules = chosen.flatMap((g) => g.rules);
  const delays = chosen.map((g) => g.crawlDelay).filter((d): d is number => d !== null);

  return {
    matchedAgent,
    crawlDelay: delays.length ? Math.max(...delays) : null,
    isAllowed(pathWithQuery: string) {
      const path = normalizePath(pathWithQuery);
      if (path === "/robots.txt") return true;
      let best: Rule | null = null;
      for (const r of rules) {
        if (!matches(r.pattern, path)) continue;
        if (!best || r.pattern.length > best.pattern.length || (r.pattern.length === best.pattern.length && r.allow && !best.allow)) best = r;
      }
      return best ? best.allow : true;
    },
  };
}

/** Everything allowed (robots.txt missing: HTTP 4xx). */
export const ALLOW_ALL: Robots = { isAllowed: () => true, crawlDelay: null, matchedAgent: null };
/** Nothing allowed (robots.txt unreachable: HTTP 5xx or network error — RFC 9309 §2.3.1.4). */
export const DISALLOW_ALL: Robots = { isAllowed: (p) => normalizePath(p) === "/robots.txt", crawlDelay: null, matchedAgent: null };

/** Percent-encoding normalised: unreserved characters decoded, other escapes upper case, raw non-ASCII encoded. */
function encodeSegment(s: string): string {
  return s
    .replace(/%[0-9a-fA-F]{2}/g, (m) => {
      const ch = String.fromCharCode(Number.parseInt(m.slice(1), 16));
      return /[A-Za-z0-9\-._~]/.test(ch) ? ch : m.toUpperCase();
    })
    .replace(/[^\x21-\x7e]/g, (c) => encodeURIComponent(c));
}

function normalizePath(p: string): string {
  const path = encodeSegment(p || "/");
  return path.startsWith("/") ? path : "/" + path;
}

/** Same normalisation for a rule, keeping its "*" wildcards and "$" end anchor. */
function normalizePattern(p: string): string {
  const anchored = p.endsWith("$");
  const body = (anchored ? p.slice(0, -1) : p).split("*").map(encodeSegment).join("*");
  return (body.startsWith("/") || body.startsWith("*") ? body : "/" + body) + (anchored ? "$" : "");
}

function matches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith("$");
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const re = new RegExp("^" + body.split("*").map(escapeRe).join(".*") + (anchored ? "$" : ""));
  return re.test(path);
}

const escapeRe = (s: string) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
