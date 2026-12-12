import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/session";

export const instant = false;

/** Product pages are added on Admin → Shop pages (the old "New crawler" form is gone). */
export default async function NewCrawlerPage() {
  await requireAdmin();
  redirect("/admin/shop-pages");
}
