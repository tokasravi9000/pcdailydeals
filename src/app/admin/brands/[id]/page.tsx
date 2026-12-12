import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { Notice, PageHeader } from "@/components/admin/page-header";
import { buttonClass } from "@/components/ui/button";
import { requireStaff } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { deleteBrandAction } from "../actions";
import { BrandForm } from "../forms";

export const metadata: Metadata = { title: "Edit brand" };
export const instant = false;

export default async function EditBrandPage({ params, searchParams }: PageProps<"/admin/brands/[id]">) {
  await requireStaff();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const brand = await db.brand.findUnique({ where: { id }, include: { _count: { select: { products: true } } } });
  if (!brand) notFound();

  return (
    <>
      <PageHeader title={brand.name} description={`${brand._count.products} products`} back={{ href: "/admin/brands", label: "Brands" }} />
      {sp.error === "has-products" && <Notice tone="error">This brand still has products, so it can&apos;t be deleted.</Notice>}
      <div className="rounded-2xl border border-line bg-surface p-6">
        <BrandForm initialValues={{ id: brand.id, name: brand.name, slug: brand.slug, logoUrl: brand.logoUrl ?? "", aliases: brand.aliases.join("\n") }} />
      </div>
      <section className="mt-8 rounded-2xl border border-danger/30 p-6">
        <h2 className="text-lg font-semibold">Delete brand</h2>
        {brand._count.products === 0 ? (
          <form action={deleteBrandAction.bind(null, brand.id)} className="mt-3">
            <ConfirmButton message={`Delete the brand “${brand.name}”?`} className={buttonClass("danger", "md")}>
              <Trash2 className="size-4" aria-hidden /> Delete “{brand.name}”
            </ConfirmButton>
          </form>
        ) : (
          <p className="mt-2 text-sm text-fg-muted">Only brands without products can be deleted.</p>
        )}
      </section>
    </>
  );
}
