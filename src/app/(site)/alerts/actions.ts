"use server";

import { headers } from "next/headers";
import { refresh } from "next/cache";
import { z } from "zod";
import { AlertError, confirmAlert, createAlert, MAX_ALERTS, normalizeEmail, unsubscribe } from "@/lib/alerts/service";
import { getCurrentUser, requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatINR, parseINR } from "@/lib/money";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export type AlertFormState = { ok?: boolean; message?: string; errors?: Record<string, string[]> };

const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
};

const MAX_PRICE = 10_00_00_000_00; // ₹10 crore in paise

function parseTarget(raw: string): number | string {
  const paise = parseINR(raw);
  if (paise === null || paise < 100) return "Enter a price in rupees, e.g. 45000.";
  if (paise > MAX_PRICE) return "That price is too high.";
  return paise;
}

/** "E-mail me when the price drops to ₹X." Guests get a confirmation e-mail first. */
export async function createAlertAction(productId: string, _prev: AlertFormState, fd: FormData): Promise<AlertFormState> {
  // Bots fill every field; people never see this one.
  if (str(fd, "website")) return { ok: true, message: "Check your inbox to confirm the alert." };

  const ip = clientIp(await headers());
  const perIp = await rateLimit(`alert:ip:${ip}`, 20, 60 * 60);
  if (!perIp.ok) return { message: "Too many alerts in a short time. Please try again in an hour." };

  const target = parseTarget(str(fd, "target"));
  if (typeof target === "string") return { errors: { target: [target] } };

  const sessionUser = await getCurrentUser();
  let email: string;
  let verified = false;
  if (sessionUser) {
    const u = await db.user.findUnique({ where: { id: sessionUser.id }, select: { email: true, emailVerified: true } });
    if (!u) return { message: "Please log in again." };
    email = u.email;
    verified = Boolean(u.emailVerified);
  } else {
    const parsed = z.string().trim().max(254).email("Enter a valid e-mail address.").safeParse(str(fd, "email"));
    if (!parsed.success) return { errors: { email: parsed.error.issues.map((i) => i.message) } };
    email = normalizeEmail(parsed.data);
  }

  try {
    const r = await createAlert({ productId, targetPrice: target, email, userId: sessionUser?.id ?? null, verified });
    if (sessionUser) refresh();
    if (r.status === "ACTIVE") {
      return {
        ok: true,
        message: r.updated
          ? `Alert changed: we'll e-mail ${r.email} when it costs ${formatINR(target)} or less.`
          : `Done. We'll e-mail ${r.email} when it costs ${formatINR(target)} or less.`,
      };
    }
    return {
      ok: true,
      message: `Almost done: we sent a link to ${r.email}. The alert starts once you click it (check the spam folder too).`,
    };
  } catch (e) {
    if (e instanceof AlertError) return { message: e.message };
    throw e;
  }
}

export async function confirmAlertAction(token: string, _prev: AlertFormState): Promise<AlertFormState> {
  void _prev;
  try {
    const a = await confirmAlert(token);
    return { ok: true, message: `Your alert is on. We'll e-mail you when ${a.product.name} costs ${formatINR(a.targetPrice)} or less.` };
  } catch (e) {
    if (e instanceof AlertError) return { message: e.message };
    throw e;
  }
}

export async function unsubscribeAction(token: string, _prev: AlertFormState, fd: FormData): Promise<AlertFormState> {
  try {
    const all = fd.get("all") === "on";
    const n = await unsubscribe(token, all);
    if (n === 0) return { ok: true, message: "There was nothing left to stop: this alert had already ended." };
    return { ok: true, message: all ? `Done. ${n} price ${n === 1 ? "alert" : "alerts"} stopped. You won't get alert e-mails any more.` : "Done. This price alert is stopped." };
  } catch (e) {
    if (e instanceof AlertError) return { message: e.message };
    throw e;
  }
}

// ── Account: manage own alerts ───────────────────────────

/** The alerts that belong to the signed-in user: own ones, plus guest alerts to the same (confirmed) address. */
async function ownAlert(alertId: string) {
  const sessionUser = await requireUser("/account/alerts");
  const user = await db.user.findUniqueOrThrow({ where: { id: sessionUser.id }, select: { id: true, email: true, emailVerified: true } });
  const alert = await db.priceAlert.findFirst({
    where: { id: alertId, OR: [{ userId: user.id }, ...(user.emailVerified ? [{ email: user.email }] : [])] },
    select: { id: true, productId: true, status: true, email: true, confirmedAt: true },
  });
  return { user, alert };
}

export async function deleteAlertAction(alertId: string) {
  const { alert } = await ownAlert(alertId);
  if (alert) await db.priceAlert.delete({ where: { id: alert.id } });
  refresh();
  return { ok: true, message: "Alert removed." };
}

/** New target price; also restarts an alert that was sent or stopped. */
export async function updateAlertAction(alertId: string, _prev: AlertFormState, fd: FormData): Promise<AlertFormState> {
  const { user, alert } = await ownAlert(alertId);
  if (!alert) return { message: "This alert doesn't exist any more." };
  const target = parseTarget(str(fd, "target"));
  if (typeof target === "string") return { errors: { target: [target] } };
  const product = await db.product.findUnique({ where: { id: alert.productId }, select: { lowestTotal: true, inStockCount: true } });
  if (product?.lowestTotal != null && product.inStockCount > 0 && target >= product.lowestTotal) {
    return { errors: { target: [`It already costs ${formatINR(product.lowestTotal)}. Pick a lower price.`] } };
  }
  if (alert.status !== "ACTIVE" && alert.status !== "PENDING_CONFIRMATION") {
    const open = await db.priceAlert.count({ where: { email: alert.email, status: { in: ["ACTIVE", "PENDING_CONFIRMATION"] } } });
    if (open >= MAX_ALERTS) return { message: `You already have ${MAX_ALERTS} price alerts.` };
  }
  // A confirmed account, or an alert confirmed before, restarts without another e-mail.
  const status = user.emailVerified || alert.confirmedAt ? "ACTIVE" : "PENDING_CONFIRMATION";
  await db.priceAlert.update({
    where: { id: alert.id },
    data: { targetPrice: target, status, userId: user.id, triggeredAt: null, triggeredPrice: null, confirmedAt: status === "ACTIVE" ? new Date() : undefined },
  });
  refresh();
  return { ok: true, message: `Alert set to ${formatINR(target)}.` };
}
