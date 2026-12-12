import "server-only";
import type { Shop } from "@/generated/prisma/client";
import { paiseToRupees } from "@/lib/products/schema";
import type { ShopValues } from "./fields";

const pct = (d: { toString(): string } | null) => (d === null ? "" : String(Number((Number(d.toString()) * 100).toFixed(2))));

export function shopToValues(s: Shop): ShopValues {
  return {
    id: s.id, name: s.name, slug: s.slug, websiteUrl: s.websiteUrl, logoUrl: s.logoUrl ?? "", kind: s.kind,
    digitalSellerType: s.digitalSellerType ?? "", description: s.description ?? "", city: s.city ?? "", gstin: s.gstin ?? "",
    rating: s.rating === null ? "" : String(s.rating), ratingCount: s.ratingCount ? String(s.ratingCount) : "", ratingSource: s.ratingSource ?? "",
    defaultShipping: paiseToRupees(s.defaultShipping), freeShippingFrom: paiseToRupees(s.freeShippingFrom),
    defaultDeliveryDays: s.defaultDeliveryDays === null ? "" : String(s.defaultDeliveryDays),
    affiliateNetwork: s.affiliateNetwork ?? "", affiliateTemplate: s.affiliateTemplate ?? "",
    commissionRate: pct(s.commissionRate), conversionRate: pct(s.conversionRate), active: s.active,
  };
}

export const emptyShop: ShopValues = {
  name: "", slug: "", websiteUrl: "", logoUrl: "", kind: "RETAILER", digitalSellerType: "", description: "", city: "", gstin: "",
  rating: "", ratingCount: "", ratingSource: "", defaultShipping: "", freeShippingFrom: "", defaultDeliveryDays: "",
  affiliateNetwork: "", affiliateTemplate: "", commissionRate: "", conversionRate: "", active: true,
};
