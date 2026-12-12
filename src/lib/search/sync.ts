import "server-only";
import { db } from "@/lib/db";
import { productPath } from "@/lib/catalog/paths";
import type { Prisma } from "@/generated/prisma/client";
import { meili, PRODUCTS_INDEX } from "./meili";

/**
 * Meilisearch index settings. Typos are allowed from 4 characters, so model numbers such
 * as "5007" still find "5070". Results are only ids: prices and stock always come from the
 * database, so the index needs updating only when a product's name or codes change.
 */
export const INDEX_SETTINGS = {
  searchableAttributes: ["name", "brand", "brandAliases", "model", "mpn", "ean", "category", "shortDescription"],
  filterableAttributes: ["categoryIds", "inStock", "indexedAt"],
  sortableAttributes: ["lowestTotal"],
  rankingRules: ["words", "typo", "proximity", "attribute", "sort", "exactness", "inStockRank:desc", "offerCount:desc"],
  typoTolerance: { enabled: true, minWordSizeForTypos: { oneTypo: 4, twoTypos: 8 } },
  synonyms: {
    gpu: ["graphics card"],
    "graphics card": ["gpu"],
    cpu: ["processor"],
    processor: ["cpu"],
    ram: ["memory"],
    ssd: ["solid state drive"],
    mobo: ["motherboard"],
  },
  pagination: { maxTotalHits: 1000 },
};

const docSelect = {
  id: true, name: true, slug: true, status: true, model: true, mpn: true, shortDescription: true, imageUrl: true,
  lowestTotal: true, offerCount: true, inStockCount: true, updatedAt: true,
  brand: { select: { name: true, aliases: true } },
  category: { select: { slug: true, name: true, id: true, parentId: true } },
  identifiers: { where: { type: "EAN" as const }, select: { value: true } },
} satisfies Prisma.ProductSelect;

type DocRow = Prisma.ProductGetPayload<{ select: typeof docSelect }>;

function toDocument(p: DocRow, indexedAt: number) {
  return {
    id: p.id,
    name: p.name,
    brand: p.brand?.name ?? null,
    brandAliases: p.brand?.aliases ?? [],
    category: p.category.name,
    categoryIds: [p.category.id, p.category.parentId].filter(Boolean),
    path: productPath(p.category.slug, p.slug),
    model: p.model,
    mpn: p.mpn,
    // Stored as 14 digits; the 13-digit form is what people type.
    ean: p.identifiers.flatMap((i) => [i.value, i.value.replace(/^0+/, "")]),
    shortDescription: p.shortDescription,
    imageUrl: p.imageUrl,
    lowestTotal: p.lowestTotal,
    offerCount: p.offerCount,
    inStock: p.inStockCount > 0,
    inStockRank: p.inStockCount > 0 ? 1 : 0,
    updatedAt: p.updatedAt.getTime(),
    indexedAt,
  };
}

/** The document stored in Meilisearch for one product. Only published products are indexed. */
export async function productDocument(id: string) {
  const p = await db.product.findUnique({ where: { id }, select: docSelect });
  if (!p || p.status !== "PUBLISHED") return null;
  return toDocument(p, Date.now());
}

export async function syncProductToSearch(id: string) {
  const call = meili();
  if (!call) return;
  const doc = await productDocument(id);
  if (doc) await call("POST", `/indexes/${PRODUCTS_INDEX}/documents?primaryKey=id`, [doc]);
  else await call("DELETE", `/indexes/${PRODUCTS_INDEX}/documents/${encodeURIComponent(id)}`);
}

export async function removeProductFromSearch(id: string) {
  const call = meili();
  if (!call) return;
  await call("DELETE", `/indexes/${PRODUCTS_INDEX}/documents/${encodeURIComponent(id)}`);
}

type Task = { taskUid: number };
type TaskStatus = { status: "enqueued" | "processing" | "succeeded" | "failed" | "canceled"; error?: { message: string } | null };

async function waitForTask(call: NonNullable<ReturnType<typeof meili>>, uid: number, timeoutMs = 120_000) {
  const started = Date.now();
  for (;;) {
    const t = await call<TaskStatus>("GET", `/tasks/${uid}`);
    if (t.status === "succeeded") return;
    if (t.status === "failed" || t.status === "canceled") throw new Error(`Meilisearch task ${uid} ${t.status}: ${t.error?.message ?? ""}`);
    if (Date.now() - started > timeoutMs) throw new Error(`Meilisearch task ${uid} still ${t.status} after ${timeoutMs / 1000}s`);
    await new Promise((r) => setTimeout(r, 250));
  }
}

/**
 * Rebuilds the whole index: applies the settings, writes every published product, then
 * removes documents of products that are gone. The index stays searchable throughout.
 * Run with `npm run search:reindex`; the worker also runs it every night.
 */
export async function reindexAll(): Promise<{ indexed: number }> {
  const call = meili();
  if (!call) throw new Error("MEILI_URL is not set, so there is no search index to build. The built-in search is used instead.");

  // Creating an index that exists fails inside the task, which is fine.
  const created = await call<Task>("POST", "/indexes", { uid: PRODUCTS_INDEX, primaryKey: "id" });
  await waitForTask(call, created.taskUid).catch(() => {});
  await waitForTask(call, (await call<Task>("PATCH", `/indexes/${PRODUCTS_INDEX}/settings`, INDEX_SETTINGS)).taskUid);

  const indexedAt = Date.now();
  let indexed = 0;
  let cursor: string | undefined;
  for (;;) {
    const rows = await db.product.findMany({
      where: { status: "PUBLISHED" },
      select: docSelect,
      orderBy: { id: "asc" },
      take: 500,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    if (rows.length === 0) break;
    const task = await call<Task>("POST", `/indexes/${PRODUCTS_INDEX}/documents?primaryKey=id`, rows.map((r) => toDocument(r, indexedAt)));
    await waitForTask(call, task.taskUid);
    indexed += rows.length;
    cursor = rows[rows.length - 1].id;
  }

  const del = await call<Task>("POST", `/indexes/${PRODUCTS_INDEX}/documents/delete`, { filter: `indexedAt < ${indexedAt}` });
  await waitForTask(call, del.taskUid);
  return { indexed };
}
