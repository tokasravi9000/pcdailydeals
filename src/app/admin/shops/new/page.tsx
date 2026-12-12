import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/auth/session";
import { ShopForm } from "../forms";
import { emptyShop } from "../load";

export const metadata: Metadata = { title: "New shop" };
export const instant = false;

export default async function NewShopPage() {
  await requireAdmin();
  return (
    <>
      <PageHeader title="New shop" back={{ href: "/admin/shops", label: "Shops" }} />
      <ShopForm initialValues={emptyShop} />
    </>
  );
}
