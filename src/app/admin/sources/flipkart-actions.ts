"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import type { Prisma } from "@/generated/prisma/client";
import { audit } from "@/lib/admin/audit";
import { bool, str, type FormState } from "@/lib/admin/form";
import { requireAdmin } from "@/lib/auth/session";
import { CATALOG_TAG } from "@/lib/catalog/tags";
import { db } from "@/lib/db";
import { flipkartCredentials } from "@/lib/env";
import { CRON_RE, syncSchedules } from "@/lib/feeds/queue";
import { ensureFlipkartSource, FLIPKART_ADAPTER, flipkartConfigSchema, linkFlipkartProduct, parseFlipkartConfig } from "@/lib/sources/flipkart/import";

/** Creates the Flipkart source (and the Flipkart shop when missing). */
export async function addFlipkartSourceAction() {
  const admin = await requireAdmin();
  if (!flipkartCredentials) redirect("/admin/sources?flipkart=no-keys");
  const source = await ensureFlipkartSource();
  await audit(admin.id, "source.create", "Source", source.id, { adapter: FLIPKART_ADAPTER });
  redirect(`/admin/sources/${source.id}?created=flipkart`);
}

export async function saveFlipkartSettingsAction(sourceId: string, fd: FormData) {
  const admin = await requireAdmin();
  const source = await db.source.findUnique({ where: { id: sourceId }, select: { adapter: true, config: true } });
  if (source?.adapter !== FLIPKART_ADAPTER) redirect("/admin/sources");
  const schedule = str(fd, "schedule");
  if (schedule && !CRON_RE.test(schedule)) redirect(`/admin/sources/${sourceId}?error=schedule#settings`);
  const config = flipkartConfigSchema.parse({
    ...parseFlipkartConfig(source.config),
    mode: str(fd, "mode") === "categories" ? "categories" : "products",
    categories: fd.getAll("categories").filter((v): v is string => typeof v === "string" && /^[a-z0-9_]+$/.test(v)),
    searchResults: Math.min(10, Math.max(1, Number(str(fd, "searchResults")) || 3)),
    searchTerms: [...new Set(str(fd, "searchTerms").split(/\r?\n/).map((t) => t.trim().replace(/\s+/g, " ")).filter((t) => t.length >= 2))]
      .map((t) => t.slice(0, 100))
      .slice(0, 100),
  });
  if (config.mode === "categories" && !config.categories.length) redirect(`/admin/sources/${sourceId}?error=categories#settings`);
  await db.source.update({
    where: { id: sourceId },
    data: { config: config as unknown as Prisma.InputJsonValue, schedule: schedule || null, enabled: bool(fd, "enabled") },
  });
  await audit(admin.id, "source.update", "Source", sourceId, { ...config, schedule });
  await syncSchedules().catch(() => {});
  redirect(`/admin/sources/${sourceId}?saved=flipkart#settings`);
}

/** "Link a product": product + Flipkart link → approved offer with the current price. */
export async function linkFlipkartAction(sourceId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const productId = str(fd, "productId");
  const link = str(fd, "link");
  if (!productId) return { message: "Choose the product.", values: { link } };
  try {
    const r = await linkFlipkartProduct(sourceId, productId, link);
    if (!r.ok) return { message: r.message, values: { link } };
    await audit(admin.id, "offer.link", "Product", productId, { source: sourceId, link });
    updateTag(CATALOG_TAG);
    return { ok: true, message: r.message };
  } catch (e) {
    return { message: e instanceof Error ? e.message : String(e), values: { link } };
  }
}
