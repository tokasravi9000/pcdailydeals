import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { Notice } from "@/components/admin/page-header";
import { requireStaff } from "@/lib/auth/session";
import { getProductForEdit, getProductFormOptions } from "@/lib/products/load";
import { ProductForm } from "../../_components/product-form";

export const metadata: Metadata = { title: "Edit product" };
export const instant = false;

export default async function EditProductPage({ params, searchParams }: PageProps<"/admin/products/[id]/edit">) {
  await requireStaff();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [product, options] = await Promise.all([getProductForEdit(id), getProductFormOptions()]);
  if (!product) notFound();
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <Link href="/admin/products" className="inline-flex items-center gap-1 text-sm text-fg-muted hover:text-fg">
          <ChevronLeft className="size-4" aria-hidden /> Products
        </Link>
      </div>
      {sp.fromOffer && <Notice>Draft created from the feed offer and linked to it. Check the name and specs, add photos, then publish.</Notice>}
      {sp.merged && <Notice>Products merged. The other product&apos;s offers, identifiers and history are now here, and its old URL redirects to this page.</Notice>}
      {sp.duplicated && <Notice>Copy created as a draft. Change the name, then add its EAN, MPN and offers.</Notice>}
      {sp.error === "in-builds" && (
        <Notice tone="error">This product is part of saved PC builds and can&apos;t be deleted. Archive it instead (Status → Archived).</Notice>
      )}
      <ProductForm options={options} initial={product.values} meta={product.meta} />
    </>
  );
}
