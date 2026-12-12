import "server-only";
import { db } from "@/lib/db";

export async function shopOptions() {
  const shops = await db.shop.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, active: true } });
  return shops.map((s) => ({ value: s.id, label: s.active ? s.name : `${s.name} (inactive)` }));
}
