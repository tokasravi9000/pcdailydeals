import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { Notice, PageHeader } from "@/components/admin/page-header";
import { buttonClass } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { deleteShopAction } from "../actions";
import { ShopForm } from "../forms";
import { shopToValues } from "../load";

export const metadata: Metadata = { title: "Edit shop" };
export const instant = false;

export default async function EditShopPage({ params, searchParams }: PageProps<"/admin/shops/[id]">) {
  await requireAdmin();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const shop = await db.shop.findUnique({ where: { id }, include: { _count: { select: { offers: true, sources: true, clicks: true } } } });
  if (!shop) notFound();
  const inUse = shop._count.offers + shop._count.sources + shop._count.clicks > 0;

  return (
    <>
      <PageHeader
        title={shop.name}
        description={
          <>
            {shop._count.offers.toLocaleString("en-IN")} offers · {shop._count.sources} feeds · {shop._count.clicks.toLocaleString("en-IN")} clicks ·{" "}
            <Link href={`/admin/sources`} className="text-brand hover:underline">Feeds</Link>
          </>
        }
        back={{ href: "/admin/shops", label: "Shops" }}
      />
      {sp.error === "in-use" && <Notice tone="error">This shop still has offers, feeds or clicks, so it can&apos;t be deleted. Untick “Active” instead.</Notice>}
      <ShopForm initialValues={shopToValues(shop)} />
      <section className="mt-8 rounded-2xl border border-danger/30 p-6">
        <h2 className="text-lg font-semibold">Delete shop</h2>
        {inUse ? (
          <p className="mt-2 text-sm text-fg-muted">Shops with offers, feeds or click history can only be deactivated, so reports stay correct.</p>
        ) : (
          <form action={deleteShopAction.bind(null, shop.id)} className="mt-3">
            <ConfirmButton message={`Delete the shop “${shop.name}”?`} className={buttonClass("danger", "md")}>
              <Trash2 className="size-4" aria-hidden /> Delete “{shop.name}”
            </ConfirmButton>
          </form>
        )}
      </section>
    </>
  );
}
