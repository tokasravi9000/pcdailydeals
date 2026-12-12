"use server";

import { refresh, updateTag } from "next/cache";
import type { ActResult } from "@/components/admin/act-button";
import { audit } from "@/lib/admin/audit";
import { formValues, str, type FormState } from "@/lib/admin/form";
import { requireAdmin } from "@/lib/auth/session";
import { CATALOG_TAG } from "@/lib/catalog/tags";
import { addShopPage, removeShopPage, setShopPagesSchedule, ShopPageError, startShopPageRuns } from "@/lib/crawler/shop-pages";
import { refreshProducts } from "@/lib/feeds/aggregate";
import { CRON_RE, feedQueue, syncSchedules } from "@/lib/feeds/queue";
import { CRAWLER_SCHEDULES } from "@/lib/crawler/schemas";

async function resync() {
  if (!feedQueue()) return null;
  try {
    await syncSchedules();
    return null;
  } catch (e) {
    return `Saved, but the schedule could not be updated in Redis: ${e instanceof Error ? e.message : e}`;
  }
}

export async function addShopPageAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const values = formValues(fd);
  const productId = str(fd, "productId");
  const shopId = str(fd, "shopId");
  const url = str(fd, "url");
  const errors: Record<string, string[]> = {};
  if (!productId) errors.productId = ["Choose the product."];
  if (!shopId) errors.shopId = ["Choose the shop."];
  if (!url) errors.url = ["Paste the product's page address at this shop."];
  if (Object.keys(errors).length) return { errors, values };
  try {
    const r = await addShopPage({ productId, shopId, url }, admin.id);
    await audit(admin.id, "shoppage.add", "ProductShopLink", r.link.id, { product: r.product.name, shop: r.shop.name, url: r.link.url });
    if (r.touched.length) {
      await refreshProducts(r.touched);
      updateTag(CATALOG_TAG);
    }
    await resync();
    // Keep the product chosen: the next page for the same product is the usual next step.
    return {
      ok: true,
      message: [`${r.shop.name} page added to ${r.product.name}.`, ...r.notes, r.touched.length ? "" : "Press “Check now” to read its price."].filter(Boolean).join(" "),
      values: { productId, productName: str(fd, "productName") },
    };
  } catch (e) {
    if (e instanceof ShopPageError) return { errors: { url: [e.message] }, values };
    throw e;
  }
}

export async function removeShopPageAction(linkId: string): Promise<ActResult> {
  const admin = await requireAdmin();
  const link = await removeShopPage(linkId);
  if (!link) return { ok: false, message: "This page was already removed." };
  await audit(admin.id, "shoppage.remove", "ProductShopLink", linkId, { productId: link.productId, url: link.url });
  await refreshProducts([link.productId]);
  updateTag(CATALOG_TAG);
  await resync();
  refresh();
  return { ok: true, message: "Page removed. Its price no longer shows on the product." };
}

async function run(productId?: string): Promise<ActResult> {
  const admin = await requireAdmin();
  const r = await startShopPageRuns({ productId });
  await audit(admin.id, "shoppage.run", "Product", productId ?? "all", { started: r.started, busy: r.busy });
  refresh();
  if (!r.started && !r.busy.length) return { ok: false, message: "No shop pages to check yet." };
  const busy = r.busy.length ? ` Still busy: ${r.busy.join(", ")} (try again when it finishes).` : "";
  if (!r.started) return { ok: false, message: `Already checking.${busy}` };
  return {
    ok: true,
    message: `Checking ${r.started} shop${r.started === 1 ? "" : "s"}. Each shop's pages are read about 10 seconds apart; this page updates by itself.${busy}${feedQueue() ? " (Runs in the worker: npm run worker.)" : ""}`,
  };
}

export async function checkAllAction() {
  return run();
}

export async function checkProductAction(productId: string) {
  return run(productId);
}

export async function saveScheduleAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const schedule = str(fd, "schedule");
  if (schedule && (!CRON_RE.test(schedule) || !CRAWLER_SCHEDULES.some((s) => s.value === schedule))) {
    return { errors: { schedule: ["Choose one of the options."] } };
  }
  await setShopPagesSchedule(schedule);
  await audit(admin.id, "shoppage.schedule", "Source", "shop-pages", { schedule });
  const warning = await resync();
  refresh();
  const label = CRAWLER_SCHEDULES.find((s) => s.value === schedule)?.label ?? schedule;
  return {
    ok: !warning,
    message: warning ?? (schedule ? `All shop pages are now checked automatically: ${label.toLowerCase()}.${feedQueue() ? "" : " Schedules need Redis and the worker (npm run worker)."}` : "Automatic checks switched off."),
    values: { schedule },
  };
}
