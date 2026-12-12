import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Heart, TrendingDown } from "lucide-react";
import { CategoryIcon } from "@/components/brand/category-icon";
import { requireUser } from "@/lib/auth/session";
import { categoryIndex, getAllCategories } from "@/lib/catalog/categories";
import { productPath } from "@/lib/catalog/paths";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { AccountNav } from "../account-nav";
import { UnsaveButton } from "../alerts/forms";

export const metadata: Metadata = { title: "Saved products", robots: { index: false } };
export const instant = false;

export default function SavedPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">My account</h1>
      <Suspense fallback={<div className="mt-6 h-11 border-b border-line" />}>
        <AccountNav />
      </Suspense>
      <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-3xl bg-muted" />}>
        <Saved />
      </Suspense>
    </div>
  );
}

async function Saved() {
  const user = await requireUser("/account/saved");
  const [rows, all] = await Promise.all([
    db.savedProduct.findMany({
      where: { userId: user.id, product: { status: "PUBLISHED" } },
      orderBy: { createdAt: "desc" },
      select: {
        product: {
          select: {
            id: true, name: true, slug: true, imageUrl: true, lowestTotal: true, lowestEver: true, offerCount: true, inStockCount: true,
            categoryId: true, category: { select: { slug: true } }, brand: { select: { name: true } },
          },
        },
      },
    }),
    getAllCategories(),
  ]);
  const idx = categoryIndex(all);

  if (rows.length === 0) {
    return (
      <div className="mt-8 flex flex-col items-center rounded-3xl border border-dashed border-line bg-surface px-6 py-14 text-center">
        <Heart className="size-10 text-fg-muted" aria-hidden />
        <h2 className="mt-3 font-semibold">Nothing saved yet</h2>
        <p className="mt-1 max-w-sm text-sm text-fg-muted">Press <strong>Save</strong> on a product page to keep it here with its current price.</p>
      </div>
    );
  }

  return (
    <section className="mt-8">
      <p className="text-sm text-fg-muted">{rows.length} saved {rows.length === 1 ? "product" : "products"}.</p>
      <ul className="mt-4 divide-y divide-line rounded-3xl border border-line bg-surface">
        {rows.map(({ product: p }) => {
          const cat = idx.byId.get(p.categoryId);
          const atLowest = p.lowestTotal !== null && p.lowestEver !== null && p.inStockCount > 0 && p.lowestTotal <= p.lowestEver;
          return (
            <li key={p.id} className="grid grid-cols-[3rem_1fr_auto] items-center gap-3 p-4">
              <div className="grid size-12 place-items-center overflow-hidden rounded-xl bg-muted">
                {p.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- feed images of any origin
                  <img src={p.imageUrl} alt="" className="max-h-full object-contain" />
                ) : (
                  <CategoryIcon icon={cat?.icon} className="size-5 text-brand/50" />
                )}
              </div>
              <div className="min-w-0">
                {p.brand && <p className="text-xs font-semibold uppercase tracking-wide text-accent">{p.brand.name}</p>}
                <Link href={productPath(p.category.slug, p.slug)} className="line-clamp-2 font-semibold leading-snug hover:text-brand">
                  {p.name}
                </Link>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-fg-muted">
                  <strong className="text-fg">{p.lowestTotal !== null ? formatINR(p.lowestTotal) : "No price"}</strong>
                  {p.inStockCount === 0 && p.lowestTotal !== null && <span>out of stock</span>}
                  <span>
                    {p.offerCount} {p.offerCount === 1 ? "shop" : "shops"}
                  </span>
                  {atLowest && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-best-soft px-2 py-0.5 text-[11px] font-bold text-best">
                      <TrendingDown className="size-3" aria-hidden /> Lowest ever
                    </span>
                  )}
                </p>
              </div>
              <UnsaveButton productId={p.id} name={p.name} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
