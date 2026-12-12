"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import type { ActResult } from "@/components/admin/act-button";
import { audit } from "@/lib/admin/audit";
import { requireStaff } from "@/lib/auth/session";
import { CATALOG_TAG } from "@/lib/catalog/tags";
import { db } from "@/lib/db";
import { refreshProducts } from "@/lib/feeds/aggregate";
import { matchOffers } from "@/lib/matching/engine";
import {
  approveMatch, createProductFromOffer, dismissCandidate, ignoreOffer, MatchError, mergeProducts, unmatchOffer,
} from "@/lib/matching/resolve";
import { DEFAULT_THRESHOLDS, setThresholds } from "@/lib/matching/settings";
import type { FormState } from "@/lib/admin/form";

/** Runs a queue action; turns a MatchError into a message and refreshes the queue and the site. */
async function run(fn: (userId: string) => Promise<string | ActResult>): Promise<ActResult> {
  const user = await requireStaff();
  try {
    const r = await fn(user.id);
    updateTag(CATALOG_TAG);
    return typeof r === "string" ? { ok: true, message: r } : r;
  } catch (e) {
    if (e instanceof MatchError) return { ok: false, message: e.message };
    throw e;
  }
}

export async function approveAction(offerId: string, productId: string) {
  return run(async (uid) => {
    const r = await approveMatch(offerId, productId, uid);
    return `Matched.${r.learned.length ? ` Learned ${r.learned.join(", ")} for next time.` : ""}`;
  });
}

export async function dismissAction(offerId: string, productId: string) {
  return run(async (uid) => {
    await dismissCandidate(offerId, productId, uid);
    return "Suggestion removed. It won't be suggested for this offer again.";
  });
}

export async function ignoreAction(offerId: string) {
  return run(async (uid) => {
    await ignoreOffer(offerId, uid);
    return "Offer ignored. It stays off the site; find it under “Ignored”.";
  });
}

/** From "Ignored" or an auto-match: back to the matcher. `wrong` remembers the old product as "not this one". */
export async function requeueAction(offerId: string, wrong: boolean) {
  return run(async (uid) => {
    const status = await unmatchOffer(offerId, uid, { wrong });
    const where = { AUTO_MATCHED: "matched again automatically", PENDING_REVIEW: "now in “Needs review”", UNMATCHED: "now in “No match”" } as Record<string, string>;
    return `Offer unlinked and ${where[status] ?? "re-checked"}.`;
  });
}

export async function runMatcherAction(): Promise<ActResult> {
  return run(async (uid) => {
    const r = await matchOffers({ rescore: true });
    await refreshProducts(r.touched);
    await audit(uid, "match.run", "Matching", "all", { processed: r.processed, auto: r.auto, review: r.review, none: r.none });
    return `Checked ${r.processed.toLocaleString("en-IN")} offers: ${r.auto} matched automatically, ${r.review} need review, ${r.none} without a good match.`;
  });
}

/** Approves the best suggestion of every ticked offer. */
export async function bulkApproveAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireStaff();
  const picks = fd.getAll("pick").filter((v): v is string => typeof v === "string" && v.includes(":")).slice(0, 100);
  if (!picks.length) return { message: "Tick at least one offer first." };
  let done = 0;
  const failed: string[] = [];
  for (const p of picks) {
    const [offerId, productId] = p.split(":");
    try {
      await approveMatch(offerId, productId, user.id);
      done++;
    } catch (e) {
      if (e instanceof MatchError) failed.push(e.message);
      else throw e;
    }
  }
  updateTag(CATALOG_TAG);
  return { ok: failed.length === 0, message: `${done} offer${done === 1 ? "" : "s"} matched.${failed.length ? ` ${failed.length} failed: ${failed[0]}` : ""}` };
}

export async function saveThresholdsAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireStaff();
  if (user.role !== "ADMIN") return { message: "Only admins can change the thresholds." };
  const pct = (k: string) => Number(String(fd.get(k) ?? "").replace(",", "."));
  const auto = pct("auto");
  const review = pct("review");
  const errors: Record<string, string[]> = {};
  if (!Number.isFinite(auto) || auto < 70 || auto > 100) errors.auto = ["Use a value between 70 and 100."];
  if (!Number.isFinite(review) || review < 30 || review > 95) errors.review = ["Use a value between 30 and 95."];
  if (!errors.auto && !errors.review && review >= auto) errors.review = ["Must be lower than the auto-match value."];
  if (Object.keys(errors).length) return { errors, values: { auto: String(fd.get("auto")), review: String(fd.get("review")) } };
  const t = { auto: auto / 100, review: review / 100 };
  await setThresholds(t);
  await audit(user.id, "match.thresholds", "Setting", "matching.thresholds", { ...t, defaults: DEFAULT_THRESHOLDS });
  return { ok: true, message: "Saved. Press “Run matcher” to re-check waiting offers with the new values." };
}

export async function createProductAction(offerId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireStaff();
  const name = String(fd.get("name") ?? "").trim().replace(/\s+/g, " ");
  const categoryId = String(fd.get("categoryId") ?? "");
  const brandId = String(fd.get("brandId") ?? "") || null;
  const values = { name, categoryId, brandId: brandId ?? "" };
  const errors: Record<string, string[]> = {};
  if (name.length < 3 || name.length > 160) errors.name = ["Enter a name of 3–160 characters."];
  if (!categoryId) errors.categoryId = ["Choose a category."];
  else if (await db.category.findFirst({ where: { parentId: categoryId }, select: { id: true } })) {
    errors.categoryId = ["Choose the most specific category (one without sub-categories)."];
  }
  if (brandId && !(await db.brand.findUnique({ where: { id: brandId }, select: { id: true } }))) errors.brandId = ["That brand no longer exists."];
  if (Object.keys(errors).length) return { errors, values };
  let productId: string;
  try {
    productId = (await createProductFromOffer(offerId, { name, categoryId, brandId }, user.id)).productId;
  } catch (e) {
    if (e instanceof MatchError) return { message: e.message, values };
    throw e;
  }
  updateTag(CATALOG_TAG);
  redirect(`/admin/products/${productId}/edit?fromOffer=1`);
}

export async function mergeAction(fromId: string, intoId: string): Promise<ActResult> {
  const user = await requireStaff();
  try {
    await mergeProducts(fromId, intoId, user.id);
  } catch (e) {
    if (e instanceof MatchError) return { ok: false, message: e.message };
    throw e;
  }
  updateTag(CATALOG_TAG);
  return { ok: true, message: "Products merged.", href: `/admin/products/${intoId}/edit?merged=1` };
}
