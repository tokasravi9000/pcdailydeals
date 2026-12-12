/** Shared by the shop form (client) and its server action. Plain module: no "use client". */
export const AFFILIATE_NETWORKS = [
  { value: "", label: "None" },
  { value: "amazon", label: "Amazon Associates" },
  { value: "flipkart", label: "Flipkart Affiliate" },
  { value: "cuelinks", label: "Cuelinks" },
  { value: "earnkaro", label: "EarnKaro" },
  { value: "vcommission", label: "vCommission" },
  { value: "admitad", label: "Admitad" },
  { value: "impact", label: "Impact" },
  { value: "direct", label: "Direct agreement" },
] as const;

export type ShopValues = {
  id?: string;
  name: string;
  slug: string;
  websiteUrl: string;
  logoUrl: string;
  kind: string;
  digitalSellerType: string;
  description: string;
  city: string;
  gstin: string;
  rating: string;
  ratingCount: string;
  ratingSource: string;
  defaultShipping: string;
  freeShippingFrom: string;
  defaultDeliveryDays: string;
  affiliateNetwork: string;
  affiliateTemplate: string;
  commissionRate: string;
  conversionRate: string;
  active: boolean;
};
