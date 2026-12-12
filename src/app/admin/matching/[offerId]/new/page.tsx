import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/page-header";
import { flattenTree } from "@/lib/admin/categories";
import { requireStaff } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { newProductDefaults } from "@/lib/matching/resolve";
import { formatINR } from "@/lib/money";
import { NewProductFromOfferForm } from "./form";

export const metadata: Metadata = { title: "New product from offer" };
export const instant = false;

export default async function NewFromOfferPage({ params }: PageProps<"/admin/matching/[offerId]/new">) {
  await requireStaff();
  const { offerId } = await params;
  const [offer, defaults, cats, brands] = await Promise.all([
    db.offer.findUnique({
      where: { id: offerId },
      select: { title: true, price: true, ean: true, mpn: true, brandRaw: true, categoryRaw: true, url: true, productId: true, shop: { select: { name: true } } },
    }),
    newProductDefaults(offerId),
    db.category.findMany({ select: { id: true, name: true, parentId: true, sortOrder: true } }),
    db.brand.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  if (!offer || !defaults) notFound();
  const parents = new Set(cats.map((c) => c.parentId).filter(Boolean));
  const categories = flattenTree(cats).map(({ c, depth }) => ({
    value: c.id,
    label: `${" ".repeat((depth - 1) * 3)}${c.name}`,
    disabled: parents.has(c.id),
  }));

  return (
    <>
      <PageHeader
        title="Create a product from this offer"
        description="Makes a draft product and links the offer to it. Specs the title states clearly (e.g. 12 GB, RTX 5070) are filled in; check them and publish from the product editor."
        back={{ href: "/admin/matching", label: "Matching queue" }}
      />
      <section className="mb-6 rounded-2xl border border-line bg-surface p-5 text-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-fg-muted">Offer</p>
        <p className="mt-1 font-semibold">{offer.title}</p>
        <p className="mt-1 text-xs text-fg-muted">
          {offer.shop.name} · {formatINR(offer.price)}
          {offer.brandRaw && ` · brand “${offer.brandRaw}”`}
          {offer.ean && ` · EAN ${offer.ean}`}
          {offer.mpn && ` · MPN ${offer.mpn}`}
          {offer.categoryRaw && ` · feed category “${offer.categoryRaw}”`}
        </p>
        {offer.productId && <p className="mt-2 text-xs font-medium text-warn">This offer is linked to a product already; creating a new one moves it.</p>}
      </section>
      <section className="rounded-2xl border border-line bg-surface p-6">
        <NewProductFromOfferForm offerId={offerId} defaults={defaults} categories={categories} brands={brands.map((b) => ({ value: b.id, label: b.name }))} />
      </section>
    </>
  );
}
