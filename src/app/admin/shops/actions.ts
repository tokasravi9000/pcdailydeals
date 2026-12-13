"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { audit } from "@/lib/admin/audit";
import { affiliateTemplateProblem } from "@/lib/affiliate/link";
import { addError, bool, formValues, orNull, str, urlOrPath, zodErrors, type FormState } from "@/lib/admin/form";
import { requireAdmin } from "@/lib/auth/session";
import { CATALOG_TAG } from "@/lib/catalog/tags";
import { db } from "@/lib/db";
import { refreshProducts } from "@/lib/feeds/aggregate";
import { SLUG_RE, slugify } from "@/lib/slug";
import { AFFILIATE_NETWORKS } from "./fields";

const optNumber = (max: number, msg: string) =>
  z.union([z.literal(""), z.string().regex(/^\d+(\.\d{1,2})?$/, msg).refine((v) => Number(v) <= max, msg)]);

const shopSchema = z.object({
  name: z.string().min(1, "Enter the shop name.").max(80),
  slug: z.string().min(1).max(60).regex(SLUG_RE, "Lower-case letters, numbers and hyphens only."),
  websiteUrl: z.string().regex(/^https?:\/\/[^\s]+$/i, "Enter the shop's address, starting with https://"),
  logoUrl: urlOrPath,
  kind: z.enum(["RETAILER", "MARKETPLACE"]),
  digitalSellerType: z.union([z.literal(""), z.enum(["OFFICIAL", "AUTHORIZED", "MARKETPLACE"])]),
  description: z.string().max(1000),
  city: z.string().max(60),
  gstin: z.union([z.literal(""), z.string().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "A GSTIN has 15 characters, e.g. 29ABCDE1234F1Z5.")]),
  rating: optNumber(5, "A rating from 0 to 5, e.g. 4.3."),
  ratingCount: z.union([z.literal(""), z.string().regex(/^\d{1,9}$/, "A whole number.")]),
  ratingSource: z.string().max(80),
  defaultShipping: optNumber(100000, "An amount in ₹, e.g. 99."),
  freeShippingFrom: optNumber(10000000, "An amount in ₹, e.g. 499."),
  defaultDeliveryDays: z.union([z.literal(""), z.string().regex(/^\d{1,3}$/, "Days, e.g. 3.")]),
  affiliateNetwork: z.enum(AFFILIATE_NETWORKS.map((n) => n.value) as [string, ...string[]]),
  affiliateTemplate: z.union([
    z.literal(""),
    z.string().max(1000).superRefine((v, ctx) => {
      const problem = affiliateTemplateProblem(v);
      if (problem) ctx.addIssue({ code: "custom", message: problem });
    }),
  ]),
  commissionRate: optNumber(100, "A percentage, e.g. 3.5."),
  conversionRate: optNumber(100, "A percentage, e.g. 2."),
});

const paise = (v: string) => (v === "" ? null : Math.round(Number(v) * 100));
const pct = (v: string) => (v === "" ? null : (Number(v) / 100).toFixed(4));

export async function saveShopAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const values = formValues(fd);
  const id = str(fd, "id") || null;
  const name = str(fd, "name");
  const raw = Object.fromEntries(Object.keys(shopSchema.shape).map((k) => [k, str(fd, k)])) as Record<keyof typeof shopSchema.shape, string>;
  raw.slug = raw.slug.toLowerCase() || slugify(name);
  raw.gstin = raw.gstin.toUpperCase();
  const parsed = shopSchema.safeParse(raw);
  const errors = parsed.success ? {} : zodErrors(parsed.error);

  const before = id ? await db.shop.findUnique({ where: { id } }) : null;
  if (id && !before) return { message: "This shop no longer exists." };
  if (await db.shop.findFirst({ where: { slug: raw.slug, id: id ? { not: id } : undefined }, select: { id: true } })) {
    addError(errors, "slug", "Another shop already uses this slug.");
  }
  if (await db.shop.findFirst({ where: { name: { equals: name, mode: "insensitive" }, id: id ? { not: id } : undefined }, select: { id: true } })) {
    addError(errors, "name", "A shop with this name already exists.");
  }
  if (Object.keys(errors).length || !parsed.success) return { errors, values, message: "Please fix the highlighted fields." };

  const d = parsed.data;
  const data = {
    name: d.name,
    slug: d.slug,
    websiteUrl: d.websiteUrl,
    logoUrl: orNull(d.logoUrl),
    kind: d.kind,
    digitalSellerType: d.digitalSellerType || null,
    description: orNull(d.description),
    city: orNull(d.city),
    gstin: orNull(d.gstin),
    rating: d.rating === "" ? null : Number(d.rating),
    ratingCount: d.ratingCount === "" ? 0 : Number(d.ratingCount),
    ratingSource: orNull(d.ratingSource),
    defaultShipping: paise(d.defaultShipping),
    freeShippingFrom: paise(d.freeShippingFrom),
    defaultDeliveryDays: d.defaultDeliveryDays === "" ? null : Number(d.defaultDeliveryDays),
    affiliateNetwork: d.affiliateNetwork || null,
    affiliateTemplate: orNull(d.affiliateTemplate),
    commissionRate: pct(d.commissionRate),
    conversionRate: pct(d.conversionRate),
    active: bool(fd, "active"),
  };

  let shopId = id;
  if (id) {
    await db.shop.update({ where: { id }, data });
    await audit(admin.id, "shop.update", "Shop", id, data);
  } else {
    const created = await db.shop.create({ data });
    shopId = created.id;
    await audit(admin.id, "shop.create", "Shop", created.id, data);
  }

  // Turning a shop on/off or changing its shipping rules changes product prices and offer counts.
  if (before && (before.active !== data.active || before.defaultShipping !== data.defaultShipping || before.freeShippingFrom !== data.freeShippingFrom)) {
    const offers = await db.offer.findMany({ where: { shopId: shopId!, productId: { not: null } }, select: { productId: true }, distinct: ["productId"] });
    await refreshProducts(offers.map((o) => o.productId!));
  }
  updateTag(CATALOG_TAG);
  if (!id) redirect(`/admin/shops?created=${encodeURIComponent(data.name)}`);
  return { ok: true, message: "Saved.", values };
}

/** Only shops without offers, feeds or clicks can be deleted; otherwise deactivate them. */
export async function deleteShopAction(id: string) {
  const admin = await requireAdmin();
  const shop = await db.shop.findUnique({ where: { id }, include: { _count: { select: { offers: true, sources: true, clicks: true } } } });
  if (!shop) redirect("/admin/shops");
  if (shop._count.offers || shop._count.sources || shop._count.clicks) redirect(`/admin/shops/${id}?error=in-use`);
  await db.shop.delete({ where: { id } });
  await audit(admin.id, "shop.delete", "Shop", id, { name: shop.name });
  updateTag(CATALOG_TAG);
  redirect("/admin/shops?deleted=1");
}
