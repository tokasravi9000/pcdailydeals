/**
 * The product form's data and its validation. Used by the browser form (React Hook Form)
 * AND the server action, so both check exactly the same rules.
 * Money is typed in rupees ("1299" or "1299.50") and converted to paise on the server.
 */
import { z } from "zod";
import { normalizeGtin } from "@/lib/feeds/normalize";
import { SLUG_RE } from "@/lib/slug";

export const PRODUCT_STATUSES = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
export const STOCK_STATUSES = ["IN_STOCK", "LOW_STOCK", "OUT_OF_STOCK", "PREORDER", "UNKNOWN"] as const;
export const CONDITIONS = ["NEW", "REFURBISHED", "USED"] as const;
export const SELLER_TYPES = ["OFFICIAL", "AUTHORIZED", "MARKETPLACE"] as const;

const rupees = z
  .string()
  .trim()
  .regex(/^\d{1,8}(\.\d{1,2})?$/, "Enter an amount in ₹, e.g. 1299 or 1299.50.");
const optionalRupees = z.union([z.literal(""), rupees]);
const httpUrl = z
  .string()
  .trim()
  .max(2000)
  .regex(/^https?:\/\/\S+$/i, "Enter a full address starting with https://");
const optionalUrl = z.union([z.literal(""), httpUrl]);

export const offerInputSchema = z.object({
  id: z.string().optional(),
  /** "feed" offers belong to an import: only `active` can be changed here. */
  origin: z.enum(["manual", "feed"]),
  sourceName: z.string().optional(),
  shopId: z.string().min(1, "Pick a shop."),
  url: httpUrl,
  affiliateUrl: optionalUrl,
  price: rupees,
  shipping: optionalRupees,
  stock: z.enum(STOCK_STATUSES),
  deliveryDays: z.union([z.literal(""), z.string().regex(/^\d{1,3}$/, "Days, e.g. 3.")]),
  condition: z.enum(CONDITIONS),
  sellerType: z.union([z.literal(""), z.enum(SELLER_TYPES)]),
  active: z.boolean(),
});
export type OfferInput = z.infer<typeof offerInputSchema>;

export const imageInputSchema = z.object({
  id: z.string(),
  key: z.string(),
  alt: z.string().trim().max(200, "Keep alt text under 200 characters."),
  thumb: z.string(),
  medium: z.string(),
});

const relatedSchema = z.object({ id: z.string(), name: z.string(), path: z.string().optional() });

export const specValueSchema = z.union([z.string(), z.number(), z.boolean(), z.array(z.string()), z.null()]);

export const productInputSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "Enter the product name.").max(200),
  slug: z
    .string()
    .trim()
    .min(2, "At least 2 characters.")
    .max(120)
    .regex(SLUG_RE, "Lower-case letters, numbers and single hyphens, e.g. asus-tuf-rtx-5070-ti."),
  categoryId: z.string().min(1, "Pick a category."),
  brandId: z.string(),
  type: z.enum(["PHYSICAL", "DIGITAL"]),
  ean: z
    .string()
    .trim()
    .refine((v) => v === "" || normalizeGtin(v) !== null, "Not a valid EAN/GTIN: check the digits (the last one is a checksum)."),
  mpn: z.string().trim().max(80),
  model: z.string().trim().max(80),
  shortDescription: z.string().trim().max(160, "At most 160 characters."),
  description: z.string().max(50_000, "The description is too long."),
  status: z.enum(PRODUCT_STATUSES),
  releasedAt: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.")]),
  // Untouched inputs are undefined in the browser form.
  specs: z.record(z.string(), specValueSchema.optional()),
  images: z.array(imageInputSchema).max(20, "At most 20 images."),
  offers: z.array(offerInputSchema).max(100),
  metaTitle: z.string().trim().max(70, "Search engines cut titles after ~60 characters."),
  metaDescription: z.string().trim().max(170, "Search engines cut descriptions after ~160 characters."),
  canonicalUrl: optionalUrl,
  ogImageUrl: z.union([z.literal(""), httpUrl, z.string().regex(/^\/\S+$/, "A full https:// address or a /path.")]),
  noindex: z.boolean(),
  related: z.array(relatedSchema).max(24),
  compatible: z.array(relatedSchema).max(48),
  variantGroupId: z.string(),
  /** Create a new variant group with this name (when variantGroupId is "new"). */
  variantGroupName: z.string().trim().max(120),
});
export type ProductInput = z.infer<typeof productInputSchema>;

// ───────────── specs: checked against the category's template ─────────────

export type SpecFieldDef = {
  key: string;
  label: string;
  group: string | null;
  type: "NUMBER" | "TEXT" | "ENUM" | "MULTI" | "BOOLEAN";
  unit: string | null;
  options: string[];
  required: boolean;
};

/**
 * Cleans the spec values against the template: numbers become numbers, unknown keys are
 * dropped, empty values removed. `requireAll` (publishing) also enforces required fields.
 */
export function checkSpecs(fields: SpecFieldDef[], values: Record<string, unknown>, requireAll: boolean) {
  const clean: Record<string, string | number | boolean | string[]> = {};
  const errors: Record<string, string> = {};
  for (const f of fields) {
    const v = values[f.key];
    const empty = v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
    if (empty) {
      if (requireAll && f.required && f.type !== "BOOLEAN") errors[f.key] = `${f.label} is required to publish.`;
      continue;
    }
    switch (f.type) {
      case "NUMBER": {
        const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
        if (!Number.isFinite(n)) errors[f.key] = `${f.label}: enter a number.`;
        else if (n < 0 || n > 1e9) errors[f.key] = `${f.label}: out of range.`;
        else clean[f.key] = n;
        break;
      }
      case "BOOLEAN":
        clean[f.key] = v === true || v === "true";
        break;
      case "ENUM": {
        const s = String(v);
        if (f.options.length && !f.options.includes(s)) errors[f.key] = `${f.label}: pick one of the listed values.`;
        else clean[f.key] = s;
        break;
      }
      case "MULTI": {
        const arr = (Array.isArray(v) ? v : [v]).map(String);
        const bad = arr.filter((x) => f.options.length && !f.options.includes(x));
        if (bad.length) errors[f.key] = `${f.label}: unknown value ${bad.join(", ")}.`;
        else clean[f.key] = arr;
        break;
      }
      default: {
        const s = String(v).trim().slice(0, 300);
        if (s) clean[f.key] = s;
      }
    }
  }
  return { clean, errors };
}

export const emptyOffer = (shopId = ""): OfferInput => ({
  origin: "manual",
  shopId,
  url: "",
  affiliateUrl: "",
  price: "",
  shipping: "",
  stock: "IN_STOCK",
  deliveryDays: "",
  condition: "NEW",
  sellerType: "",
  active: true,
});

export const paiseToRupees = (p: number | null | undefined) =>
  p === null || p === undefined ? "" : p % 100 === 0 ? String(p / 100) : (p / 100).toFixed(2);
export const rupeesToPaise = (r: string) => Math.round(Number(r) * 100);
