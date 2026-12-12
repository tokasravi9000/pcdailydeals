"use server";

import * as cheerio from "cheerio";
import { isLinksCrawler } from "@/lib/crawler/links";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import { audit } from "@/lib/admin/audit";
import { addError, bool, formValues, str, zodErrors, type FormState } from "@/lib/admin/form";
import { requireAdmin } from "@/lib/auth/session";
import { CATALOG_TAG } from "@/lib/catalog/tags";
import { CRAWL_LIMITS, type CrawlerConfig } from "@/lib/crawler/config";
import { loadRobots } from "@/lib/crawler/policy";
import { runCrawl } from "@/lib/crawler/run";
import { checkUrlLines, crawlerSchema, domainSchema, TERMS_ERROR, termsRequired, URL_PROBLEM } from "@/lib/crawler/schemas";
import { db } from "@/lib/db";
import { refreshProducts } from "@/lib/feeds/aggregate";
import { CRON_RE, enqueueImport, feedQueue, syncSchedules } from "@/lib/feeds/queue";
import { notifyCatalogChanged } from "@/lib/feeds/revalidate";
import { protocolOf } from "./util";

async function resyncSchedules() {
  if (!feedQueue()) return null;
  try {
    await syncSchedules();
    return null;
  } catch (e) {
    return `Saved, but the schedule could not be updated in Redis: ${e instanceof Error ? e.message : e}`;
  }
}

// ───────────────────────────── Step 1: domains ─────────────────────────────

export async function saveDomainAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const values = formValues(fd);
  const original = str(fd, "original");
  const editing = Boolean(original);
  const parsed = domainSchema.safeParse({
    domain: original || str(fd, "domain"),
    delaySec: str(fd, "delaySec") || "10",
    maxPages: str(fd, "maxPages") || "500",
    notes: str(fd, "notes"),
    crawlAllowed: bool(fd, "crawlAllowed"),
    termsChecked: bool(fd, "termsChecked"),
  });
  const errors = parsed.success ? {} : zodErrors(parsed.error);
  if (termsRequired(editing, bool(fd, "crawlAllowed")) && !bool(fd, "termsChecked")) addError(errors, "termsChecked", TERMS_ERROR);
  if (Object.keys(errors).length || !parsed.success) return { errors, values };
  const { domain, delaySec, maxPages, notes, crawlAllowed } = parsed.data;

  if (!editing && (await db.domainPolicy.findUnique({ where: { domain }, select: { domain: true } }))) {
    return { errors: { domain: [`${domain} is already in the list.`] }, values };
  }
  const data = { crawlAllowed, crawlDelayMs: delaySec * 1000, maxPagesPerRun: maxPages, notes: notes || null };
  await db.domainPolicy.upsert({ where: { domain }, create: { domain, ...data }, update: data });
  await audit(admin.id, editing ? "crawler.domain.update" : "crawler.domain.create", "DomainPolicy", domain, data);
  refresh();
  return { ok: true, message: editing ? `${domain} saved.` : `${domain} added.`, values: editing ? values : {} };
}

/** Switches crawling of a domain off. Switching it on again goes through the form (terms box). */
export async function disableDomainAction(domain: string) {
  const admin = await requireAdmin();
  await db.domainPolicy.update({ where: { domain }, data: { crawlAllowed: false } }).catch(() => {});
  await audit(admin.id, "crawler.domain.update", "DomainPolicy", domain, { crawlAllowed: false });
  refresh();
  return { ok: true, message: `${domain} disabled. Crawlers skip its pages until you allow it again.` };
}

export async function deleteDomainAction(domain: string) {
  const admin = await requireAdmin();
  await db.domainPolicy.delete({ where: { domain } }).catch(() => {});
  await audit(admin.id, "crawler.domain.delete", "DomainPolicy", domain, {});
  redirect("/admin/crawler?tab=domains&domain=deleted");
}

export type RobotsReport = {
  domain: string;
  status: "ok" | "missing" | "unreachable";
  detail: string;
  /** Applies to our bot: its own group, "*", or none. */
  matchedAgent: string | null;
  rootAllowed: boolean;
  crawlDelay: number | null;
  /** The crawlers' pages on this domain that robots.txt blocks. */
  pages: { total: number; blocked: string[] };
  raw: string | null;
  checkedAt: string;
};

/** Reads robots.txt again now and reports what it means for our bot and the listed pages. */
export async function checkRobotsAction(domain: string): Promise<RobotsReport> {
  await requireAdmin();
  const state = await loadRobots(domain, protocolOf(domain), true);
  const crawlers = await db.source.findMany({ where: { type: "CRAWLER" }, select: { config: true } });
  const paths: string[] = [];
  for (const c of crawlers) {
    const urls = (c.config as { urls?: unknown })?.urls;
    if (!Array.isArray(urls)) continue;
    for (const u of urls) {
      try {
        const url = new URL(String(u));
        if (url.host === domain) paths.push(url.pathname + url.search);
      } catch {}
    }
  }
  const policy = await db.domainPolicy.findUnique({ where: { domain }, select: { robotsTxt: true } });
  refresh();
  return {
    domain,
    status: state.status,
    detail: state.detail,
    matchedAgent: state.robots.matchedAgent,
    rootAllowed: state.robots.isAllowed("/"),
    crawlDelay: state.robots.crawlDelay,
    pages: { total: paths.length, blocked: paths.filter((p) => !state.robots.isAllowed(p)) },
    raw: state.status === "ok" ? (policy?.robotsTxt ?? null) : null,
    checkedAt: new Date().toISOString(),
  };
}

// ───────────────────────────── Step 2: crawlers ─────────────────────────────

const probe = cheerio.load("<p></p>");
function selectorProblem(sel: string): string | null {
  if (!sel) return null;
  const looksLikeValue = /^[₹\d.,\s]+$/.test(sel) || (/\s/.test(sel) && !/[.#[\]>:*]/.test(sel) && sel.split(/\s+/).length > 3);
  try {
    probe(sel);
  } catch {
    return looksLikeValue
      ? "Type a CSS selector here (where the value sits on the page), not the value itself. Leave it empty: the page's product data is read automatically."
      : "Not a valid CSS selector. Example: .a-price .a-offscreen. Leave it empty if unsure.";
  }
  return looksLikeValue ? "This looks like the value itself, not a CSS selector. Leave it empty: the page's product data is read automatically." : null;
}

export async function saveCrawlerAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const values = formValues(fd);
  const id = str(fd, "id") || null;
  const existing = id ? await db.source.findFirst({ where: { id, type: "CRAWLER" } }) : null;
  if (id && !existing) return { message: "This crawler no longer exists." };
  if (existing && isLinksCrawler(existing)) return { message: "This crawler is managed by Admin → Shop pages: add or remove its pages there." };

  const parsed = crawlerSchema.safeParse({
    name: str(fd, "name"),
    shopId: str(fd, "shopId"),
    priceSelector: str(fd, "priceSelector"),
    stockSelector: str(fd, "stockSelector"),
    shippingSelector: str(fd, "shippingSelector"),
    titleSelector: str(fd, "titleSelector"),
  });
  const errors = parsed.success ? {} : zodErrors(parsed.error);
  // A selector must be valid CSS: an invalid one (e.g. the price "17069" or the product name typed in) stops the whole run.
  for (const key of ["priceSelector", "stockSelector", "shippingSelector", "titleSelector"] as const) {
    const problem = selectorProblem(str(fd, key));
    if (problem) addError(errors, key, problem);
  }

  const schedule = str(fd, "schedule") === "custom" ? str(fd, "scheduleCustom") : str(fd, "schedule");
  if (schedule && !CRON_RE.test(schedule)) addError(errors, "schedule", "Use 5 cron fields, e.g. 0 */6 * * * (every 6 hours).");

  // Same check as the form shows live: every line a URL on an allowed domain; duplicates dropped.
  const allowed = await db.domainPolicy.findMany({ where: { crawlAllowed: true }, select: { domain: true } });
  const check = checkUrlLines(str(fd, "urls"), new Set(allowed.map((d) => d.domain)));
  if (!check.urls.length && !check.problems.length) addError(errors, "urls", "Add at least one product page address (https://…), one per line.");
  if (check.problems.length) {
    const first = check.problems.slice(0, 3).map((p) => `line ${p.line}: ${URL_PROBLEM[p.status as "not-url" | "not-allowed"]}${p.host ? ` (${p.host})` : ""}`);
    addError(errors, "urls", `Fix ${check.problems.length === 1 ? "this line" : `${check.problems.length} lines`}: ${first.join("; ")}${check.problems.length > 3 ? " …" : ""}.`);
  }
  if (check.urls.length > CRAWL_LIMITS.maxUrlsPerSource) addError(errors, "urls", `At most ${CRAWL_LIMITS.maxUrlsPerSource} pages per crawler.`);
  if (parsed.success && !(await db.shop.findUnique({ where: { id: parsed.data.shopId }, select: { id: true } }))) {
    addError(errors, "shopId", "That shop no longer exists.");
  }
  if (Object.keys(errors).length || !parsed.success) return { errors, values };

  const d = parsed.data;
  const config: CrawlerConfig = {
    urls: check.urls,
    priceSelector: d.priceSelector || undefined,
    stockSelector: d.stockSelector || undefined,
    shippingSelector: d.shippingSelector || undefined,
    titleSelector: d.titleSelector || undefined,
    browser: bool(fd, "browser"),
  };
  const data = {
    name: d.name,
    type: "CRAWLER" as const,
    adapter: config.browser ? "crawler-browser" : "crawler-cheerio",
    shopId: d.shopId,
    schedule: schedule || null,
    enabled: bool(fd, "enabled"),
    config: config as unknown as Prisma.InputJsonValue,
  };

  let savedId: string;
  if (existing) {
    await db.source.update({ where: { id: existing.id }, data });
    savedId = existing.id;
    await audit(admin.id, "crawler.update", "Source", savedId, { ...data, config: { ...config, urls: check.urls.length } });
  } else {
    savedId = (await db.source.create({ data })).id;
    await audit(admin.id, "crawler.create", "Source", savedId, { name: d.name, urls: check.urls.length });
  }
  const warning = await resyncSchedules();

  if (str(fd, "intent") === "run") {
    await startRun(savedId, admin.id);
    redirect(`/admin/crawler?tab=runs&crawler=${savedId}&run=started`);
  }
  if (!existing) redirect(`/admin/crawler/${savedId}?created=1`);
  const dropped = check.duplicates ? ` ${check.duplicates} duplicate address${check.duplicates === 1 ? "" : "es"} removed.` : "";
  refresh();
  return { ok: !warning, message: (warning ?? "Saved.") + dropped, values: { ...values, urls: check.urls.join("\n") } };
}

/** Queues a run (worker) or starts it inside the web server. False when one is already going. */
async function startRun(sourceId: string, adminId: string) {
  const active = await db.sourceRun.findFirst({
    where: { sourceId, status: { in: ["QUEUED", "RUNNING"] }, startedAt: { gt: new Date(Date.now() - 3 * 3_600_000) } },
    select: { id: true },
  });
  if (active) return false;
  const run = await db.sourceRun.create({ data: { sourceId, status: "QUEUED" } });
  await audit(adminId, "crawler.run", "Source", sourceId, { runId: run.id });
  if (feedQueue()) {
    await enqueueImport(sourceId, run.id);
  } else {
    after(async () => {
      try {
        const s = await runCrawl(sourceId, { runId: run.id });
        if (s.created || s.updated || s.vanished) await notifyCatalogChanged();
      } catch (e) {
        console.error("[crawl]", e);
        await db.sourceRun.update({ where: { id: run.id }, data: { status: "FAILED", finishedAt: new Date(), message: String(e).slice(0, 500) } }).catch(() => {});
      }
    });
  }
  return true;
}

/** "Run now". `from` decides where the admin lands: the Run & results tab or the crawler's page. */
export async function runCrawlerAction(sourceId: string, from: "tabs" | "detail" = "detail") {
  const admin = await requireAdmin();
  const source = await db.source.findFirst({ where: { id: sourceId, type: "CRAWLER" }, select: { id: true } });
  if (!source) redirect("/admin/crawler?tab=runs");
  const started = await startRun(sourceId, admin.id);
  const run = started ? "started" : "busy";
  redirect(from === "tabs" ? `/admin/crawler?tab=runs&crawler=${sourceId}&run=${run}` : `/admin/crawler/${sourceId}?run=${run}#runs`);
}

export async function deleteCrawlerAction(sourceId: string) {
  const admin = await requireAdmin();
  const source = await db.source.findFirst({ where: { id: sourceId, type: "CRAWLER" } });
  if (!source) redirect("/admin/crawler?tab=runs");
  const productIds = (
    await db.offer.findMany({ where: { sourceId, productId: { not: null } }, select: { productId: true }, distinct: ["productId"] })
  ).map((o) => o.productId!);
  await db.source.delete({ where: { id: sourceId } }); // offers, price changes and runs go with it
  await refreshProducts(productIds);
  await audit(admin.id, "crawler.delete", "Source", sourceId, { name: source.name, products: productIds.length });
  await resyncSchedules();
  updateTag(CATALOG_TAG);
  redirect("/admin/crawler?tab=runs&deleted=1");
}
