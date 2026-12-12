import { ogCard, OG_SIZE } from "@/lib/seo/og";

export const alt = "PCdailydeals: compare PC component and laptop prices in India";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return ogCard({
    eyebrow: "Price comparison for India",
    title: "PC parts, laptops and software at the lowest price",
    subtitle: "Prices from Indian shops incl. GST and shipping, a year of price history and price drop alerts.",
  });
}
