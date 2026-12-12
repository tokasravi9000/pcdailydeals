import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireStaff } from "@/lib/auth/session";
import { emptyProductInput, getProductFormOptions } from "@/lib/products/load";
import { ProductForm } from "../_components/product-form";

export const metadata: Metadata = { title: "New product" };
export const instant = false;

export default async function NewProductPage({ searchParams }: PageProps<"/admin/products/new">) {
  await requireStaff();
  const [sp, options] = await Promise.all([searchParams, getProductFormOptions()]);
  const wanted = typeof sp.category === "string" ? sp.category : "";
  const category = options.categories.find((c) => c.id === wanted);
  const initial = emptyProductInput(category?.id ?? "");
  if (category?.isDigital) initial.type = "DIGITAL";
  // "Save & add another" adds ?n=<time> so the form starts fresh even on the same URL.
  const key = typeof sp.n === "string" ? sp.n : "first";
  return (
    <>
      <Link href="/admin/products" className="mb-3 inline-flex items-center gap-1 text-sm text-fg-muted hover:text-fg">
        <ChevronLeft className="size-4" aria-hidden /> Products
      </Link>
      <ProductForm key={key} options={options} initial={initial} meta={{ path: null, status: "NEW", updatedAt: null, lowestTotal: null, offerCount: 0 }} />
    </>
  );
}
