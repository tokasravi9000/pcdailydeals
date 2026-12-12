"use server";

import { updateTag } from "next/cache";
import { audit } from "@/lib/admin/audit";
import { str, type FormState } from "@/lib/admin/form";
import { requireStaff } from "@/lib/auth/session";
import { CATALOG_TAG } from "@/lib/catalog/tags";
import { db } from "@/lib/db";
import { refreshProducts } from "@/lib/feeds/aggregate";
import { formatINR, parseINR } from "@/lib/money";
import { syncProductToSearch } from "@/lib/search/sync";

const MAX_PRICE = 100_000_000 * 100; // ₹10 crore

async function afterChange(productId: string | null) {
  if (productId) {
    await refreshProducts([productId]);
    await syncProductToSearch(productId).catch((e) => console.warn("[search]", e instanceof Error ? e.message : e));
  }
  updateTag(CATALOG_TAG);
}

/** Hide / show an offer on the site. A reason is required when hiding (it shows in the admin and the audit log). */
export async function saveVisibilityAction(offerId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireStaff();
  const hidden = str(fd, "hidden") === "1";
  const reason = str(fd, "hiddenReason").slice(0, 200);
  const values = { hidden: hidden ? "1" : "0", hiddenReason: reason };
  if (hidden && reason.length < 3) return { errors: { hiddenReason: ["Say why the offer is hidden (e.g. “wrong price in feed”)."] }, values };
  const offer = await db.offer.findUnique({ where: { id: offerId }, select: { productId: true, hidden: true } });
  if (!offer) return { message: "This offer no longer exists." };
  await db.offer.update({ where: { id: offerId }, data: { hidden, hiddenReason: hidden ? reason : null } });
  await audit(user.id, hidden ? "offer.hide" : "offer.show", "Offer", offerId, hidden ? { reason } : {});
  await afterChange(offer.productId);
  return { ok: true, message: hidden ? "Offer hidden. It no longer shows on the site or counts for the lowest price." : "Offer visible again.", values };
}

/**
 * Manual price: wins over the feed price until cleared or until the end of the chosen day (IST).
 * Shipping still comes from the feed / shop default.
 */
export async function saveOverrideAction(offerId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireStaff();
  const rawPrice = str(fd, "overridePrice");
  const until = str(fd, "overrideUntil");
  const note = str(fd, "note").slice(0, 200);
  const values = { overridePrice: rawPrice, overrideUntil: until, note };
  const errors: Record<string, string[]> = {};
  const price = parseINR(rawPrice);
  if (price === null || price < 100 || price > MAX_PRICE) errors.overridePrice = ["Enter a price in ₹ between 1 and 10,00,00,000."];
  let untilDate: Date | null = null;
  if (until) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(until)) errors.overrideUntil = ["Use a date."];
    else {
      // End of that day in India (UTC+5:30).
      untilDate = new Date(`${until}T23:59:59.999+05:30`);
      if (Number.isNaN(untilDate.getTime()) || untilDate.getTime() < Date.now()) errors.overrideUntil = ["Pick today or a later date."];
    }
  }
  if (note.length < 3) errors.note = ["Add a short note (e.g. “shop confirmed sale price by phone”)."];
  if (Object.keys(errors).length) return { errors, values };
  const offer = await db.offer.findUnique({ where: { id: offerId }, select: { productId: true, price: true, overridePrice: true } });
  if (!offer) return { message: "This offer no longer exists." };
  await db.offer.update({ where: { id: offerId }, data: { overridePrice: price, overrideUntil: untilDate } });
  await audit(user.id, "offer.override", "Offer", offerId, { price, feedPrice: offer.price, until: untilDate?.toISOString() ?? null, note, before: offer.overridePrice });
  await afterChange(offer.productId);
  const diff = Math.abs(price! - offer.price) / Math.max(offer.price, 1);
  return {
    ok: true,
    message: `Price set to ${formatINR(price!)}${untilDate ? ` until ${until}` : " until you clear it"}.${diff > 0.5 ? " Note: that is more than 50 % away from the feed price." : ""}`,
    values,
  };
}

export async function clearOverrideAction(offerId: string) {
  const user = await requireStaff();
  const offer = await db.offer.findUnique({ where: { id: offerId }, select: { productId: true, overridePrice: true } });
  if (!offer) return { ok: false, message: "This offer no longer exists." };
  await db.offer.update({ where: { id: offerId }, data: { overridePrice: null, overrideUntil: null } });
  await audit(user.id, "offer.override-clear", "Offer", offerId, { was: offer.overridePrice });
  await afterChange(offer.productId);
  return { ok: true, message: "Override cleared. The feed price applies again." };
}
