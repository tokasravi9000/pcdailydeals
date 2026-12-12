import "server-only";
import { randomUUID } from "node:crypto";
import sanitizeHtml from "sanitize-html";
import type { Prisma } from "@/generated/prisma/client";
import { audit } from "@/lib/admin/audit";
import { RESERVED_SLUGS } from "@/lib/admin/categories";
import { productPath } from "@/lib/catalog/paths";
import { db } from "@/lib/db";
import { refreshProducts } from "@/lib/feeds/aggregate";
import { normalizeGtin, normalizeMpn, urlKey } from "@/lib/feeds/normalize";
import { normalizeTitle } from "@/lib/matching/text";
import { deleteImageFiles, imageUrl } from "./images";
import { getProductFormOptions } from "./load";
import { checkSpecs, productInputSchema, rupeesToPaise } from "./schema";

export type SaveIntent = "save" | "publish" | "autosave";
export type SaveResult =
  | { ok: true; id: string; path: string; status: string; message: string }
  | { ok: false; message: string; fieldErrors?: Record<string, string>; specErrors?: Record<string, string> };

/** Only formatting a product description needs. Everything else (scripts, styles, iframes, on* handlers) is removed. */
export function sanitizeDescription(html: string) {
  const clean = sanitizeHtml(html, {
    allowedTags: ["h2", "h3", "h4", "p", "br", "strong", "b", "em", "i", "u", "s", "ul", "ol", "li", "a", "blockquote", "code", "hr"],
    allowedAttributes: { a: ["href", "rel", "target"] },
    allowedSchemes: ["http", "https", "mailto"],
    transformTags: {
      h1: "h2",
      a: (tag, attribs) => ({ tagName: "a", attribs: { href: attribs.href ?? "#", rel: "nofollow noopener", target: "_blank" } }),
    },
  }).trim();
  return clean === "<p></p>" ? "" : clean;
}

/** The single source that holds offers typed in on product pages. */
export async function manualSourceId(tx: Prisma.TransactionClient = db) {
  const found = await tx.source.findFirst({ where: { adapter: "manual" }, select: { id: true } });
  if (found) return found.id;
  const created = await tx.source.create({
    data: { name: "Manual entries (admin)", type: "MANUAL", adapter: "manual", enabled: false },
  });
  return created.id;
}

const brandSlugOf = async (brandId: string) =>
  brandId ? ((await db.brand.findUnique({ where: { id: brandId }, select: { slug: true } }))?.slug ?? "") : "";

/**
 * Validates and saves the whole product form in one transaction.
 * Drafts may be incomplete; publishing enforces required spec fields.
 */
export async function saveProduct(raw: unknown, intent: SaveIntent, userId: string): Promise<SaveResult> {
  const parsed = productInputSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[i.path.join(".")] ??= i.message;
    return { ok: false, message: "Please fix the highlighted fields.", fieldErrors };
  }
  const input = parsed.data;
  const status = intent === "publish" ? "PUBLISHED" : input.status;
  const existing = input.id
    ? await db.product.findUnique({
        where: { id: input.id },
        include: { category: { select: { slug: true } }, images: true, identifiers: true, offers: true },
      })
    : null;
  if (input.id && !existing) return { ok: false, message: "This product no longer exists." };
  if (intent === "autosave" && (existing ? existing.status !== "DRAFT" : status !== "DRAFT")) {
    return { ok: false, message: "Only drafts are saved automatically." };
  }

  const options = await getProductFormOptions();
  const category = options.categories.find((c) => c.id === input.categoryId);
  const fieldErrors: Record<string, string> = {};
  if (!category) fieldErrors.categoryId = "Pick a category (not a top-level group).";
  const { clean: specs, errors: specErrors } = checkSpecs(category?.fields ?? [], input.specs, status === "PUBLISHED");

  // Slug: unique in the category, and not hiding a sub-category page (/<category>/<slug>).
  if (category) {
    const clash = await db.product.findFirst({
      where: { categoryId: category.id, slug: input.slug, id: input.id ? { not: input.id } : undefined },
      select: { name: true },
    });
    if (clash) fieldErrors.slug = `“${clash.name}” already uses this URL in this category.`;
    const sub = await db.category.findFirst({ where: { parentId: category.id, slug: input.slug }, select: { name: true } });
    if (sub) fieldErrors.slug = `The sub-category “${sub.name}” uses this URL.`;
    if (RESERVED_SLUGS.has(input.slug)) fieldErrors.slug = "This word is reserved. Pick another slug.";
  }
  if (input.brandId && !options.brands.some((b) => b.id === input.brandId)) fieldErrors.brandId = "That brand no longer exists.";

  // Identifiers must point to one product only.
  const ean = input.ean ? normalizeGtin(input.ean) : null;
  if (ean) {
    const other = await db.productIdentifier.findFirst({
      where: { type: "EAN", value: ean, productId: input.id ? { not: input.id } : undefined },
      select: { product: { select: { name: true } } },
    });
    if (other) fieldErrors.ean = `This EAN belongs to “${other.product.name}”.`;
  }
  const brandSlug = await brandSlugOf(input.brandId);
  const mpnNorm = input.mpn ? normalizeMpn(input.mpn) : null;
  const mpnKey = mpnNorm ? `${brandSlug || "nobrand"}:${mpnNorm}` : null;
  if (mpnKey) {
    const other = await db.productIdentifier.findFirst({
      where: { type: "MPN", value: mpnKey, productId: input.id ? { not: input.id } : undefined },
      select: { product: { select: { name: true } } },
    });
    if (other) fieldErrors.mpn = `This MPN belongs to “${other.product.name}”.`;
  }

  // Offers: one live offer per shop and condition; shop links must be unique.
  const manualOffers = input.offers.filter((o) => o.origin === "manual");
  const keepFeed = new Map(input.offers.filter((o) => o.origin === "feed" && o.id).map((o) => [o.id!, o]));
  const seen = new Map<string, number>();
  input.offers.forEach((o, i) => {
    if (!o.active) return;
    const k = `${o.shopId}|${o.condition}`;
    if (seen.has(k)) fieldErrors[`offers.${i}.shopId`] = `This shop already has a ${o.condition.toLowerCase()} offer in row ${seen.get(k)! + 1}.`;
    else seen.set(k, i);
  });
  for (const [i, o] of input.offers.entries()) {
    if (o.origin !== "manual" || !o.active) continue;
    let pathPart = "";
    try {
      pathPart = new URL(o.url).pathname.replace(/\/+$/, "");
    } catch {}
    const candidates = await db.offer.findMany({
      where: {
        shopId: o.shopId, hidden: false, id: o.id ? { not: o.id } : undefined,
        ...(pathPart.length > 3 ? { url: { contains: pathPart } } : { url: o.url }),
      },
      select: { url: true, productId: true, product: { select: { name: true } } },
      take: 50,
    });
    const dup = candidates.find((c) => urlKey(c.url) === urlKey(o.url) && (!input.id || c.productId !== input.id));
    if (dup) fieldErrors[`offers.${i}.url`] = `This shop link is already used for “${dup.product?.name ?? "an unmatched feed offer"}”.`;
  }

  // Images: only fresh uploads or this product's own images.
  const imageIds = input.images.map((i) => i.id);
  const imgRows = await db.productImage.findMany({ where: { id: { in: imageIds } } });
  if (imgRows.some((r) => r.productId && r.productId !== input.id)) fieldErrors.images = "An image belongs to another product.";

  if (Object.keys(fieldErrors).length || Object.keys(specErrors).length) {
    return { ok: false, message: Object.keys(specErrors).length && !Object.keys(fieldErrors).length ? "Fill in the required specifications to publish." : "Please fix the highlighted fields.", fieldErrors, specErrors };
  }

  const description = sanitizeDescription(input.description);
  const now = new Date();
  const data = {
    name: input.name,
    slug: input.slug,
    categoryId: input.categoryId,
    brandId: input.brandId || null,
    type: input.type,
    model: input.model || null,
    mpn: input.mpn || null,
    matchTitle: normalizeTitle(input.name),
    specs,
    status,
    releasedAt: input.releasedAt ? new Date(`${input.releasedAt}T00:00:00Z`) : null,
    shortDescription: input.shortDescription || null,
    description: description || null,
    metaTitle: input.metaTitle || null,
    metaDescription: input.metaDescription || null,
    canonicalUrl: input.canonicalUrl || null,
    ogImageUrl: input.ogImageUrl || null,
    noindex: input.noindex,
  } satisfies Prisma.ProductUncheckedUpdateInput;

  const removedImages = existing ? existing.images.filter((i) => !imageIds.includes(i.id)) : [];
  const offerChangesFor: string[] = [];

  const id = await db.$transaction(async (tx) => {
    // Variant group
    let variantGroupId: string | null = input.variantGroupId || null;
    if (input.variantGroupId === "new") {
      variantGroupId = input.variantGroupName
        ? (await tx.variantGroup.create({ data: { name: input.variantGroupName } })).id
        : null;
    }

    const product = existing
      ? await tx.product.update({ where: { id: existing.id }, data: { ...data, variantGroupId } })
      : await tx.product.create({ data: { ...data, variantGroupId } });

    // Old URL → new URL when the address changed.
    const newPath = productPath(category!.slug, input.slug);
    if (existing) {
      const oldPath = productPath(existing.category.slug, existing.slug);
      if (oldPath !== newPath) {
        await tx.productRedirect.upsert({ where: { path: oldPath }, create: { path: oldPath, productId: product.id }, update: { productId: product.id } });
      }
    }
    await tx.productRedirect.deleteMany({ where: { path: newPath } });

    // Identifiers: the form edits the first EAN and the MPN; extra EANs from matching stay.
    const firstEan = existing?.identifiers.find((i) => i.type === "EAN");
    if (firstEan && firstEan.value !== ean) await tx.productIdentifier.delete({ where: { id: firstEan.id } });
    if (ean && firstEan?.value !== ean) {
      await tx.productIdentifier.create({ data: { productId: product.id, type: "EAN", value: ean } });
    }
    await tx.productIdentifier.deleteMany({ where: { productId: product.id, type: "MPN", value: { not: mpnKey ?? "" } } });
    if (mpnKey) {
      await tx.productIdentifier.upsert({ where: { type_value: { type: "MPN", value: mpnKey } }, create: { productId: product.id, type: "MPN", value: mpnKey }, update: {} });
    }

    // Images: order = sort order, first = main.
    for (const [i, img] of input.images.entries()) {
      await tx.productImage.update({ where: { id: img.id }, data: { productId: product.id, sortOrder: i, alt: img.alt } });
    }
    if (removedImages.length) await tx.productImage.deleteMany({ where: { id: { in: removedImages.map((i) => i.id) } } });
    const main = input.images[0];
    if (main) await tx.product.update({ where: { id: product.id }, data: { imageUrl: imageUrl(main.key, "medium"), imageSource: "admin upload" } });
    else if (existing?.imageSource === "admin upload") await tx.product.update({ where: { id: product.id }, data: { imageUrl: null, imageSource: null } });

    // Offers typed in here live in the "manual" source; feed offers can only be switched on/off.
    const srcId = await manualSourceId(tx);
    const shops = await tx.shop.findMany({ where: { id: { in: manualOffers.map((o) => o.shopId) } } });
    const keptManual = new Set(manualOffers.map((o) => o.id).filter(Boolean));
    for (const o of existing?.offers ?? []) {
      if (o.sourceId === srcId && !keptManual.has(o.id)) await tx.offer.delete({ where: { id: o.id } });
      else if (o.sourceId !== srcId) {
        const f = keepFeed.get(o.id);
        if (f && o.hidden === f.active) {
          await tx.offer.update({ where: { id: o.id }, data: { hidden: !f.active, hiddenReason: f.active ? null : "Switched off in the product editor" } });
        }
      }
    }
    for (const o of manualOffers) {
      const shop = shops.find((s) => s.id === o.shopId);
      const price = rupeesToPaise(o.price);
      const shipping = o.shipping === "" ? null : rupeesToPaise(o.shipping);
      const est = shipping ?? (shop?.freeShippingFrom !== null && shop?.freeShippingFrom !== undefined && price >= shop.freeShippingFrom ? 0 : (shop?.defaultShipping ?? 0));
      const fields = {
        shopId: o.shopId, title: input.name, brandRaw: null, ean, mpn: input.mpn || null, url: o.url,
        affiliateUrl: o.affiliateUrl || null, price, shipping, total: price + est, stock: o.stock,
        deliveryDays: o.deliveryDays === "" ? null : Number(o.deliveryDays), condition: o.condition,
        sellerType: o.sellerType || null, hidden: !o.active, hiddenReason: o.active ? null : "Switched off in the product editor",
        lastSeenAt: now,
      };
      const prev = o.id ? existing?.offers.find((x) => x.id === o.id && x.sourceId === srcId) : undefined;
      if (prev) {
        const changed = prev.price !== price || prev.shipping !== shipping || prev.stock !== o.stock;
        await tx.offer.update({ where: { id: prev.id }, data: { ...fields, ...(changed ? { priceChangedAt: now } : {}) } });
        if (changed) {
          await tx.offerPriceChange.create({ data: { offerId: prev.id, price, shipping, total: fields.total, stock: o.stock, recordedAt: now } });
          offerChangesFor.push(prev.id);
        }
      } else {
        const created = await tx.offer.create({
          data: {
            ...fields, sourceId: srcId, externalId: randomUUID(), productId: product.id,
            matchStatus: "APPROVED", matchMethod: "MANUAL", matchConfidence: 1, matchedAt: now,
          },
        });
        await tx.offerPriceChange.create({ data: { offerId: created.id, price, shipping, total: fields.total, stock: o.stock, recordedAt: now } });
        offerChangesFor.push(created.id);
      }
    }

    // Relations: RELATED is one-way, COMPATIBLE is stored both ways.
    await tx.productRelation.deleteMany({ where: { productId: product.id, type: "RELATED" } });
    await tx.productRelation.deleteMany({ where: { OR: [{ productId: product.id }, { relatedId: product.id }], type: "COMPATIBLE" } });
    const relRows: Prisma.ProductRelationCreateManyInput[] = [];
    input.related.filter((r) => r.id !== product.id).forEach((r, i) => relRows.push({ productId: product.id, relatedId: r.id, type: "RELATED", sortOrder: i }));
    input.compatible.filter((r) => r.id !== product.id).forEach((r, i) => {
      relRows.push({ productId: product.id, relatedId: r.id, type: "COMPATIBLE", sortOrder: i });
      relRows.push({ productId: r.id, relatedId: product.id, type: "COMPATIBLE", sortOrder: 0 });
    });
    if (relRows.length) await tx.productRelation.createMany({ data: relRows, skipDuplicates: true });

    return product.id;
  });

  // Files of removed images, and empty variant groups.
  for (const img of removedImages) await deleteImageFiles(img.key);
  await db.variantGroup.deleteMany({ where: { products: { none: {} } } });
  await refreshProducts([id]);

  // Audit: which fields changed.
  const changed = existing
    ? (Object.keys(data) as (keyof typeof data)[]).filter((k) => JSON.stringify(existing[k as keyof typeof existing] ?? null) !== JSON.stringify(data[k] ?? null))
    : ["created"];
  if (input.offers.length || offerChangesFor.length) changed.push("offers");
  await audit(userId, existing ? (intent === "autosave" ? "product.autosave" : "product.update") : "product.create", "Product", id, {
    changed, status, priceChanges: offerChangesFor.length,
  });

  const path = productPath(category!.slug, input.slug);
  const message =
    intent === "autosave" ? "Draft saved automatically." :
    status === "PUBLISHED" ? (existing?.status === "PUBLISHED" ? "Saved. The product page is updated." : "Published.") :
    status === "ARCHIVED" ? "Saved as archived (not on the site)." : "Draft saved.";
  return { ok: true, id, path, status, message };
}
