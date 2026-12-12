"use server";

import { randomUUID } from "node:crypto";
import { unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { audit } from "@/lib/admin/audit";
import { addError, bool, formValues, str, zodErrors, type FormState } from "@/lib/admin/form";
import { requireAdmin } from "@/lib/auth/session";
import { CATALOG_TAG } from "@/lib/catalog/tags";
import { db } from "@/lib/db";
import { refreshProducts } from "@/lib/feeds/aggregate";
import { parseFeedConfig, sourceTypeOf, type FeedConfig } from "@/lib/feeds/config";
import { FEED_FIELDS, SKIP_CATEGORY } from "@/lib/feeds/fields";
import { runImport } from "@/lib/feeds/import";
import { ensureFeedsDir, feedFilePath } from "@/lib/feeds/input";
import { presetById } from "@/lib/feeds/presets";
import { CRON_RE, enqueueImport, feedQueue, syncSchedules } from "@/lib/feeds/queue";
import { notifyCatalogChanged } from "@/lib/feeds/revalidate";

const MAX_UPLOAD = 50 * 1024 * 1024;
const UPLOAD_EXT = new Set([".csv", ".tsv", ".txt", ".xml", ".json", ".gz"]);

const sourceSchema = z.object({
  name: z.string().min(2, "Enter a name.").max(80),
  shopId: z.string(),
  format: z.enum(["csv", "xml", "json"]),
  delimiter: z.enum(["auto", ",", ";", "\\t", "|"]),
  itemPath: z.string().max(120).regex(/^[\w:.$@-]*$/, "Letters, numbers and . : _ - only."),
  priceUnit: z.enum(["rupees", "paise"]),
  inputMode: z.enum(["file", "url"]),
  url: z.string().max(2000),
  schedule: z.string().max(60).refine((v) => v === "" || CRON_RE.test(v), "Use 5 cron fields, e.g. 0 */6 * * * (every 6 hours)."),
});

/** Saves an uploaded feed into FEEDS_DIR under a random name. */
async function storeUpload(file: File) {
  const ext = path.extname(file.name).toLowerCase();
  if (!UPLOAD_EXT.has(ext)) throw new Error("Upload a .csv, .tsv, .txt, .xml, .json or .gz file.");
  if (file.size > MAX_UPLOAD) throw new Error("Files up to 50 MB can be uploaded. Use a feed URL for bigger feeds.");
  await ensureFeedsDir();
  const name = `${randomUUID()}${ext}`;
  await writeFile(feedFilePath(name), Buffer.from(await file.arrayBuffer()));
  return name;
}

async function removeUpload(name: string | undefined) {
  if (name) await unlink(feedFilePath(name)).catch(() => {});
}

/** Keeps BullMQ schedules in step with the sources. Only possible with Redis. */
async function resyncSchedules() {
  if (!feedQueue()) return null;
  try {
    await syncSchedules();
    return null;
  } catch (e) {
    return `Saved, but the schedule could not be updated in Redis: ${e instanceof Error ? e.message : e}`;
  }
}

export async function saveSourceAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const values = formValues(fd);
  const id = str(fd, "id") || null;
  const existing = id ? await db.source.findUnique({ where: { id } }) : null;
  if (id && !existing) return { message: "This source no longer exists." };

  const raw = {
    name: str(fd, "name"),
    shopId: str(fd, "shopId"),
    format: str(fd, "format"),
    delimiter: str(fd, "delimiter") || "auto",
    itemPath: str(fd, "itemPath"),
    priceUnit: str(fd, "priceUnit") || "rupees",
    inputMode: str(fd, "inputMode") || "file",
    url: str(fd, "url"),
    schedule: str(fd, "schedule") === "custom" ? str(fd, "scheduleCustom") : str(fd, "schedule"),
  };
  const parsed = sourceSchema.safeParse(raw);
  const errors = parsed.success ? {} : zodErrors(parsed.error);
  if (raw.shopId && !(await db.shop.findUnique({ where: { id: raw.shopId }, select: { id: true } }))) {
    addError(errors, "shopId", "That shop no longer exists.");
  }

  const oldConfig = existing ? parseFeedConfig(existing.config) : null;
  const upload = fd.get("file");
  const hasUpload = upload instanceof File && upload.size > 0;
  if (raw.inputMode === "url") {
    if (!/^https?:\/\/\S+$/i.test(raw.url)) addError(errors, "url", "Enter the full feed address, starting with https://.");
  } else if (!hasUpload && !oldConfig?.file) {
    addError(errors, "file", "Choose the feed file to upload.");
  }
  if (Object.keys(errors).length || !parsed.success) return { errors, values };

  const d = parsed.data;
  let file = oldConfig?.file;
  let fileName = oldConfig?.fileName;
  if (d.inputMode === "file" && hasUpload) {
    try {
      file = await storeUpload(upload);
      fileName = upload.name.slice(0, 200);
    } catch (e) {
      return { errors: { file: [e instanceof Error ? e.message : "Upload failed."] }, values };
    }
  }

  const preset = presetById(str(fd, "preset"));
  const config: FeedConfig = {
    ...(oldConfig ?? parseFeedConfig({})),
    format: d.format,
    preset: preset?.id ?? oldConfig?.preset,
    delimiter: d.delimiter,
    itemPath: d.itemPath,
    priceUnit: d.priceUnit,
    url: d.inputMode === "url" ? d.url : undefined,
    file: d.inputMode === "file" ? file : undefined,
    fileName: d.inputMode === "file" ? fileName : undefined,
  };
  const applyPreset = preset && (!existing || bool(fd, "applyPreset"));
  const data = {
    name: d.name,
    type: sourceTypeOf(d.format),
    adapter: existing?.adapter === "seed" ? "seed" : (preset?.id ?? existing?.adapter ?? "generic-feed"),
    shopId: d.shopId || null,
    schedule: d.schedule || null,
    enabled: bool(fd, "enabled"),
    config: config as unknown as Prisma.InputJsonValue,
    ...(applyPreset ? { fieldMapping: preset.mapping as Prisma.InputJsonValue } : {}),
  };

  let savedId: string;
  if (existing) {
    await db.source.update({ where: { id: existing.id }, data });
    savedId = existing.id;
    // A replaced upload or a switch to URL leaves the old file unused.
    if (oldConfig?.file && oldConfig.file !== config.file) await removeUpload(oldConfig.file);
    await audit(admin.id, "source.update", "Source", savedId, { ...data, config: { ...config, url: config.url ? "(set)" : undefined } });
  } else {
    const created = await db.source.create({ data });
    savedId = created.id;
    await audit(admin.id, "source.create", "Source", savedId, { name: d.name, preset: preset?.id ?? null });
  }
  const warning = await resyncSchedules();
  if (!existing) redirect(`/admin/sources/${savedId}?created=1`);
  return { ok: !warning, message: warning ?? "Saved.", values: { ...values, file: "" } };
}

export async function saveMappingAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const id = str(fd, "id");
  const source = await db.source.findUnique({ where: { id }, select: { id: true } });
  if (!source) return { message: "This source no longer exists." };
  const mapping: Record<string, string> = {};
  for (const f of FEED_FIELDS) {
    const v = str(fd, `map:${f.key}`).slice(0, 300);
    if (v) mapping[f.key] = v;
  }
  const missing = FEED_FIELDS.filter((f) => f.required && !mapping[f.key]);
  if (missing.length) return { message: `Map the required fields: ${missing.map((f) => f.label).join(", ")}.` };
  await db.source.update({ where: { id }, data: { fieldMapping: mapping } });
  await audit(admin.id, "source.mapping", "Source", id, mapping);
  return { ok: true, message: "Field mapping saved." };
}

export async function saveCategoryMappingAction(sourceId: string, fd: FormData) {
  const admin = await requireAdmin();
  const source = await db.source.findUnique({ where: { id: sourceId }, select: { categoryMapping: true } });
  if (!source) redirect("/admin/sources");
  const validSlugs = new Set((await db.category.findMany({ select: { slug: true } })).map((c) => c.slug));
  const mapping: Record<string, string> = {};
  for (const [k, v] of fd.entries()) {
    if (!k.startsWith("feedcat:") || typeof v !== "string") continue;
    const target = str(fd, `target:${k.slice(8)}`);
    if (target === SKIP_CATEGORY || validSlugs.has(target)) mapping[v.slice(0, 200)] = target;
  }
  await db.source.update({ where: { id: sourceId }, data: { categoryMapping: mapping } });
  await audit(admin.id, "source.categoryMapping", "Source", sourceId, mapping);
  redirect(`/admin/sources/${sourceId}?saved=categories#categories`);
}

/**
 * Starts an import. With Redis the worker runs it; without, it runs in this server
 * process after the response is sent (fine for small and medium feeds).
 */
export async function runNowAction(sourceId: string) {
  const admin = await requireAdmin();
  const source = await db.source.findUnique({ where: { id: sourceId }, select: { id: true, adapter: true } });
  if (!source || source.adapter === "seed") redirect("/admin/sources");
  const active = await db.sourceRun.findFirst({
    where: { sourceId, status: { in: ["QUEUED", "RUNNING"] }, startedAt: { gt: new Date(Date.now() - 3 * 3_600_000) } },
  });
  if (active) redirect(`/admin/sources/${sourceId}?run=busy#runs`);

  const run = await db.sourceRun.create({ data: { sourceId, status: "QUEUED" } });
  await audit(admin.id, "source.run", "Source", sourceId, { runId: run.id });
  if (feedQueue()) {
    await enqueueImport(sourceId, run.id);
  } else {
    after(async () => {
      try {
        const s = await runImport(sourceId, { runId: run.id });
        if (s.created || s.updated || s.vanished) await notifyCatalogChanged();
      } catch (e) {
        console.error("[feed-import]", e);
        await db.sourceRun.update({ where: { id: run.id }, data: { status: "FAILED", finishedAt: new Date(), message: String(e).slice(0, 500) } }).catch(() => {});
      }
    });
  }
  redirect(`/admin/sources/${sourceId}?run=started#runs`);
}

export async function deleteSourceAction(sourceId: string) {
  const admin = await requireAdmin();
  const source = await db.source.findUnique({ where: { id: sourceId } });
  if (!source) redirect("/admin/sources");
  const productIds = (
    await db.offer.findMany({ where: { sourceId, productId: { not: null } }, select: { productId: true }, distinct: ["productId"] })
  ).map((o) => o.productId!);
  await db.source.delete({ where: { id: sourceId } }); // offers, price changes and runs go with it
  await removeUpload(parseFeedConfig(source.config).file);
  await refreshProducts(productIds);
  await audit(admin.id, "source.delete", "Source", sourceId, { name: source.name, products: productIds.length });
  await resyncSchedules();
  updateTag(CATALOG_TAG);
  redirect("/admin/sources?deleted=1");
}
