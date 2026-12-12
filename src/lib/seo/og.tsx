import "server-only";
import { ImageResponse } from "next/og";
import { cacheLife, cacheTag } from "next/cache";
import { CATALOG_TAG } from "@/lib/catalog/tags";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/money";

export const OG_SIZE = { width: 1200, height: 630 };

/** Share card in the site's colours: brand mark, a small label, the title and an optional price line. */
export function ogCard({ eyebrow, title, subtitle, price }: { eyebrow?: string; title: string; subtitle?: string; price?: string }) {
  const size = title.length > 70 ? 54 : title.length > 40 ? 64 : 76;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between",
          padding: "64px 72px", background: "linear-gradient(135deg, #0a0b16 0%, #1e1b4b 60%, #0e7490 130%)", color: "#fff",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <svg width="64" height="64" viewBox="0 0 32 32">
            <defs>
              <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#6366f1" />
                <stop offset="1" stopColor="#06b6d4" />
              </linearGradient>
            </defs>
            <rect width="32" height="32" rx="9" fill="url(#g)" />
            <path d="M9 17.5 15.5 11H23v7.5L16.5 25z" fill="#fff" />
            <circle cx="19.5" cy="14.5" r="1.8" fill="#4f46e5" />
          </svg>
          <div style={{ display: "flex", fontSize: 40, fontWeight: 700, letterSpacing: -1 }}>
            PC<span style={{ color: "#67e8f9" }}>daily</span>deals
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {eyebrow && <div style={{ fontSize: 28, color: "#a5b4fc", textTransform: "uppercase", letterSpacing: 2 }}>{eyebrow}</div>}
          <div style={{ fontSize: size, fontWeight: 700, lineHeight: 1.1, letterSpacing: -1.5, maxWidth: 1050 }}>{title}</div>
          {subtitle && <div style={{ fontSize: 30, color: "rgba(255,255,255,.75)", maxWidth: 1000 }}>{subtitle}</div>}
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          {price ? (
            <div style={{ display: "flex", alignItems: "baseline", gap: 14, padding: "14px 26px", borderRadius: 20, background: "rgba(255,255,255,.1)" }}>
              <span style={{ fontSize: 28, color: "rgba(255,255,255,.7)" }}>from</span>
              <span style={{ fontSize: 52, fontWeight: 700 }}>{price}</span>
            </div>
          ) : (
            <div style={{ display: "flex" }} />
          )}
          <div style={{ fontSize: 26, color: "rgba(255,255,255,.6)" }}>Compare prices across Indian shops</div>
        </div>
      </div>
    ),
    OG_SIZE,
  );
}

/** Data for a product share card (published products only). */
export async function ogProduct(categorySlug: string, slug: string) {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");
  const p = await db.product.findFirst({
    where: { slug, category: { slug: categorySlug }, status: "PUBLISHED" },
    select: { name: true, lowestTotal: true, inStockCount: true, offerCount: true, brand: { select: { name: true } }, category: { select: { name: true } } },
  });
  if (!p) return null;
  const shops = p.inStockCount || p.offerCount;
  return {
    eyebrow: [p.brand?.name, p.category.name].filter(Boolean).join(" · "),
    title: p.name,
    subtitle: shops ? `${shops} ${shops === 1 ? "shop" : "shops"} compared · price history and alerts` : "Price history and price alerts",
    price: p.lowestTotal !== null ? formatINR(p.lowestTotal) : undefined,
  };
}

/** Data for a category share card. */
export async function ogCategory(slug: string) {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");
  const c = await db.category.findUnique({ where: { slug }, select: { name: true, active: true, _count: { select: { products: { where: { status: "PUBLISHED" } } } } } });
  if (!c?.active) return null;
  return {
    eyebrow: "Compare prices in India",
    title: c.name,
    subtitle: c._count.products ? `${c._count.products} products · lowest prices, price history and deals` : "Lowest prices, price history and deals",
  };
}
