import { ogCard, ogCategory, OG_SIZE } from "@/lib/seo/og";

export const alt = "Category on PCdailydeals";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ category: string }> }) {
  const { category } = await params;
  const data = await ogCategory(category);
  return ogCard(data ?? { title: "Compare prices in India" });
}
