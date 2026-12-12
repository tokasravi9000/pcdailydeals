"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db";

const MAX_SAVED = 500;

/** Saves or un-saves a product for the signed-in user. */
export async function toggleSaveAction(productId: string): Promise<{ ok: boolean; saved?: boolean; message?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Log in to save products." };
  const key = { userId_productId: { userId: user.id, productId } };
  const existing = await db.savedProduct.findUnique({ where: key, select: { productId: true } });
  if (existing) {
    await db.savedProduct.delete({ where: key });
    refresh();
    return { ok: true, saved: false };
  }
  const [product, count] = await Promise.all([
    db.product.findUnique({ where: { id: productId }, select: { status: true } }),
    db.savedProduct.count({ where: { userId: user.id } }),
  ]);
  if (!product || product.status !== "PUBLISHED") return { ok: false, message: "This product is no longer available." };
  if (count >= MAX_SAVED) return { ok: false, message: `You can save up to ${MAX_SAVED} products. Remove some first.` };
  await db.savedProduct.create({ data: { userId: user.id, productId } });
  refresh();
  return { ok: true, saved: true };
}
