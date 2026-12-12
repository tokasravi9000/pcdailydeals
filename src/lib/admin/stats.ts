import "server-only";
import { connection } from "next/server";
import { db } from "@/lib/db";

export async function getDashboardStats() {
  await connection(); // request-time data, never prerendered
  const dayAgo = new Date(Date.now() - 86_400_000);
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);
  const [products, offers, hiddenOffers, shops, categories, users, admins, changes24h, unmatched, review, clicks7d] = await Promise.all([
    db.product.count({ where: { status: "PUBLISHED" } }),
    db.offer.count(),
    db.offer.count({ where: { hidden: true } }),
    db.shop.count({ where: { active: true } }),
    db.category.count({ where: { parentId: { not: null } } }),
    db.user.count(),
    db.user.count({ where: { role: "ADMIN" } }),
    db.offerPriceChange.count({ where: { recordedAt: { gte: dayAgo } } }),
    db.offer.count({ where: { matchStatus: "UNMATCHED", productId: null } }),
    db.offer.count({ where: { matchStatus: "PENDING_REVIEW" } }),
    db.click.count({ where: { createdAt: { gte: weekAgo }, isBot: false } }),
  ]);
  return { products, offers, hiddenOffers, shops, categories, users, admins, changes24h, unmatched, review, clicks7d };
}
