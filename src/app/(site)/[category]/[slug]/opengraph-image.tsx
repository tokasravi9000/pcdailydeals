import { ogCard, ogCategory, ogProduct, OG_SIZE } from "@/lib/seo/og";

export const alt = "Price comparison on PCdailydeals";
export const size = OG_SIZE;
export const contentType = "image/png";

/** The route serves products and sub-categories; the card follows. */
export default async function Image({ params }: { params: Promise<{ category: string; slug: string }> }) {
  const { category, slug } = await params;
  const data = (await ogProduct(category, slug)) ?? (await ogCategory(slug));
  return ogCard(data ?? { title: "Compare prices in India" });
}
