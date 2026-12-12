import "server-only";
import { productPath } from "@/lib/catalog/paths";
import { randomToken, sha256 } from "@/lib/auth/tokens";
import { db } from "@/lib/db";
import { sendMail } from "@/lib/email";
import { env } from "@/lib/env";
import { isAvailable } from "@/lib/feeds/aggregate";
import { formatINR } from "@/lib/money";
import { rateLimit } from "@/lib/rate-limit";
import { alertConfirmTemplate, priceDropTemplate } from "./emails";

/**
 * Price alerts: "e-mail me when this costs ₹X or less".
 *  - Signed-in users with a confirmed e-mail: active at once.
 *  - Guests (and unconfirmed accounts): a confirmation e-mail first (double opt-in).
 *  - One e-mail when the in-stock lowest price reaches the target, then the alert stops.
 *  - Every e-mail has a one-click unsubscribe link.
 */

const DAY = 86_400_000;
/** A guest has 7 days to confirm; unconfirmed alerts are then deleted. */
export const CONFIRM_DAYS = 7;
/** Per e-mail address. */
export const MAX_ALERTS = 100;

export class AlertError extends Error {}

const unsubscribeUrl = (token: string) => `${env.APP_URL}/alerts/unsubscribe?token=${encodeURIComponent(token)}`;
const oneClickUrl = (token: string) => `${env.APP_URL}/api/alerts/unsubscribe?token=${encodeURIComponent(token)}`;
/** RFC 8058 one-click unsubscribe: Gmail and others show an "Unsubscribe" button. */
const listHeaders = (token: string) => ({
  "List-Unsubscribe": `<${oneClickUrl(token)}>`,
  "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
});

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

/** Creates an alert, or changes the target of the existing one for this product and e-mail. */
export async function createAlert(input: { productId: string; targetPrice: number; email: string; userId: string | null; verified: boolean }) {
  const email = normalizeEmail(input.email);
  const product = await db.product.findUnique({
    where: { id: input.productId },
    select: { id: true, name: true, status: true, lowestTotal: true, inStockCount: true },
  });
  if (!product || product.status !== "PUBLISHED") throw new AlertError("This product is no longer available.");
  if (product.lowestTotal !== null && product.inStockCount > 0 && input.targetPrice >= product.lowestTotal) {
    throw new AlertError(`It already costs ${formatINR(product.lowestTotal)}. Pick a lower price.`);
  }

  const existing = await db.priceAlert.findFirst({
    where: { productId: product.id, email, status: { in: ["ACTIVE", "PENDING_CONFIRMATION"] } },
    select: { id: true, status: true, unsubscribeToken: true },
  });
  const activeNow = input.verified && input.userId !== null;

  if (!existing) {
    const count = await db.priceAlert.count({ where: { email, status: { in: ["ACTIVE", "PENDING_CONFIRMATION"] } } });
    if (count >= MAX_ALERTS) throw new AlertError(`You already have ${MAX_ALERTS} price alerts. Remove some in your account first.`);
  }

  const willConfirm = !(activeNow || existing?.status === "ACTIVE");
  if (willConfirm) {
    // Confirmation e-mails to one address are limited, so nobody can flood someone's inbox.
    const perMail = await rateLimit(`alert:mail:${email}`, 5, 60 * 60);
    if (!perMail.ok) throw new AlertError("We already sent several confirmation e-mails to this address. Please check the inbox (and spam folder).");
  }

  const confirm = randomToken();
  const unsubscribe = existing?.unsubscribeToken ?? randomToken();
  const status = willConfirm ? "PENDING_CONFIRMATION" : "ACTIVE";
  const data = {
    targetPrice: input.targetPrice,
    status,
    confirmToken: sha256(confirm),
    userId: input.userId ?? undefined,
    ...(status === "ACTIVE" && !existing ? { confirmedAt: new Date() } : {}),
  } as const;

  const alert = existing
    ? await db.priceAlert.update({ where: { id: existing.id }, data: { ...data, createdAt: status === "PENDING_CONFIRMATION" ? new Date() : undefined } })
    : await db.priceAlert.create({ data: { ...data, productId: product.id, email, unsubscribeToken: unsubscribe } });

  if (alert.status === "PENDING_CONFIRMATION") {
    await sendMail({
      to: email,
      ...alertConfirmTemplate({
        productName: product.name,
        target: input.targetPrice,
        confirmUrl: `${env.APP_URL}/alerts/confirm?token=${encodeURIComponent(confirm)}`,
        unsubscribeUrl: unsubscribeUrl(unsubscribe),
      }),
    });
  }
  return { status: alert.status, updated: Boolean(existing), email };
}

/** The alert a confirmation token belongs to, if it is still waiting. */
export async function findPendingAlert(token: string) {
  if (!token || token.length > 100) return null;
  const alert = await db.priceAlert.findUnique({
    where: { confirmToken: sha256(token) },
    select: { id: true, status: true, targetPrice: true, createdAt: true, email: true, product: { select: { name: true, slug: true, category: { select: { slug: true } } } } },
  });
  return alert;
}

export async function confirmAlert(token: string) {
  const alert = await findPendingAlert(token);
  if (!alert) throw new AlertError("This confirmation link is not valid. It may have been replaced by a newer one.");
  if (alert.status === "ACTIVE") return alert; // clicked twice
  if (alert.status !== "PENDING_CONFIRMATION") throw new AlertError("This alert was stopped or has already been sent.");
  if (alert.createdAt.getTime() < Date.now() - CONFIRM_DAYS * DAY) throw new AlertError("This link has expired. Please set the alert again.");
  await db.priceAlert.update({ where: { id: alert.id }, data: { status: "ACTIVE", confirmedAt: new Date() } });
  // The price may already be at the target.
  const p = await db.priceAlert.findUnique({ where: { id: alert.id }, select: { productId: true } });
  if (p) await checkAlerts([p.productId]);
  return alert;
}

export async function findByUnsubscribeToken(token: string) {
  if (!token || token.length > 100) return null;
  return db.priceAlert.findUnique({
    where: { unsubscribeToken: token },
    select: { id: true, email: true, status: true, targetPrice: true, product: { select: { name: true, slug: true, category: { select: { slug: true } } } } },
  });
}

/** Stops one alert, or every alert of the e-mail address. Returns how many were stopped. */
export async function unsubscribe(token: string, all: boolean) {
  const alert = await findByUnsubscribeToken(token);
  if (!alert) throw new AlertError("This link is not valid.");
  const where = all ? { email: alert.email } : { id: alert.id };
  const r = await db.priceAlert.updateMany({
    where: { ...where, status: { in: ["ACTIVE", "PENDING_CONFIRMATION"] } },
    data: { status: "CANCELLED" },
  });
  return r.count;
}

/**
 * Sends the e-mails for active alerts whose target has been reached. Called after product
 * prices are recalculated (feed imports, admin edits), so no separate schedule is needed.
 */
export async function checkAlerts(productIds: Iterable<string>) {
  const ids = [...new Set(productIds)];
  if (!ids.length) return { sent: 0, failed: 0 };

  const alerts = await db.priceAlert.findMany({
    where: { status: "ACTIVE", productId: { in: ids }, product: { status: "PUBLISHED", inStockCount: { gt: 0 } } },
    select: {
      id: true, email: true, targetPrice: true, unsubscribeToken: true,
      product: { select: { id: true, name: true, slug: true, lowestTotal: true, lowestEver: true, category: { select: { slug: true } } } },
    },
  });
  const due = alerts.filter((a) => a.product.lowestTotal !== null && a.product.lowestTotal <= a.targetPrice);
  if (!due.length) return { sent: 0, failed: 0 };

  const shops = await cheapestShops([...new Set(due.map((a) => a.product.id))]);
  let sent = 0;
  let failed = 0;
  for (const a of due) {
    const price = a.product.lowestTotal!;
    // Claim the alert first, so two imports running at once never send it twice.
    const claimed = await db.priceAlert.updateMany({
      where: { id: a.id, status: "ACTIVE" },
      data: { status: "TRIGGERED", triggeredAt: new Date(), triggeredPrice: price },
    });
    if (claimed.count === 0) continue;
    try {
      await sendMail({
        to: a.email,
        headers: listHeaders(a.unsubscribeToken),
        ...priceDropTemplate({
          productName: a.product.name,
          price,
          target: a.targetPrice,
          shopName: shops.get(a.product.id) ?? null,
          lowestEver: a.product.lowestEver,
          productUrl: `${env.APP_URL}${productPath(a.product.category.slug, a.product.slug)}`,
          unsubscribeUrl: unsubscribeUrl(a.unsubscribeToken),
        }),
      });
      sent++;
    } catch (e) {
      // Try again with the next price update.
      await db.priceAlert.update({ where: { id: a.id }, data: { status: "ACTIVE", triggeredAt: null, triggeredPrice: null } });
      console.error("[alerts] e-mail failed:", e instanceof Error ? e.message : e);
      failed++;
    }
  }
  if (sent || failed) console.info(`[alerts] ${sent} price-drop e-mails sent${failed ? `, ${failed} failed` : ""}`);
  return { sent, failed };
}

/** Name of the shop with the cheapest available offer, per product (manual prices included). */
async function cheapestShops(productIds: string[]) {
  const now = new Date();
  const offers = await db.offer.findMany({
    where: { productId: { in: productIds }, hidden: false, shop: { active: true } },
    select: { productId: true, price: true, shipping: true, stock: true, overridePrice: true, overrideUntil: true, shop: { select: { name: true } } },
  });
  const best = new Map<string, { total: number; name: string }>();
  for (const o of offers) {
    if (!o.productId || !isAvailable(o.stock)) continue;
    const price = o.overridePrice !== null && (!o.overrideUntil || o.overrideUntil > now) ? o.overridePrice : o.price;
    const total = price + (o.shipping ?? 0);
    const cur = best.get(o.productId);
    if (!cur || total < cur.total) best.set(o.productId, { total, name: o.shop.name });
  }
  return new Map([...best].map(([id, v]) => [id, v.name]));
}

/** Deletes guest alerts that were never confirmed. Run daily by the worker. */
export async function cleanupAlerts() {
  const r = await db.priceAlert.deleteMany({
    where: { status: "PENDING_CONFIRMATION", createdAt: { lt: new Date(Date.now() - CONFIRM_DAYS * DAY) } },
  });
  return r.count;
}
