import type { Metadata } from "next";
import Link from "next/link";
import { MapPin, Star, Store } from "lucide-react";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { ShopLogo } from "@/components/shop/shop-logo";
import { getShops } from "@/lib/catalog/shops";

export const metadata: Metadata = {
  title: "Shops we compare",
  description: "The Indian online shops whose prices PCdailydeals compares: shipping, delivery times and what they sell.",
  alternates: { canonical: "/shops" },
};

export default async function ShopsPage() {
  const shops = await getShops();

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Breadcrumbs items={[{ name: "Shops", href: "/shops" }]} />
      <header className="mt-5 max-w-3xl">
        <h1 className="flex items-center gap-3 text-3xl font-bold tracking-tight sm:text-4xl">
          <span className="grid size-11 place-items-center rounded-2xl bg-brand-soft text-brand">
            <Store className="size-6" aria-hidden />
          </span>
          Shops we compare
        </h1>
        <p className="mt-3 text-fg-muted">
          Prices come from these {shops.length} shops. Shops can&apos;t pay for a better position: offers are always sorted by
          total price including shipping.
        </p>
      </header>

      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {shops.map((s) => (
          <li key={s.id}>
            <article className="relative flex h-full flex-col rounded-2xl border border-line bg-surface p-5 transition hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-lg hover:shadow-black/5">
              <div className="flex items-start gap-3">
                <ShopLogo name={s.name} logoUrl={s.logoUrl} />
                <div className="min-w-0">
                  <h2 className="font-semibold">
                    <Link href={`/shops/${s.slug}`} className="after:absolute after:inset-0 after:rounded-2xl">
                      {s.name}
                    </Link>
                  </h2>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-fg-muted">
                    <span>{s.kind === "MARKETPLACE" ? "Marketplace" : "Shop"}</span>
                    {s.city && (
                      <span className="inline-flex items-center gap-0.5">
                        <MapPin className="size-3" aria-hidden /> {s.city}
                      </span>
                    )}
                    {s.rating !== null && (
                      <span className="inline-flex items-center gap-0.5">
                        <Star className="size-3 fill-current text-amber-500" aria-hidden />
                        <span className="font-semibold text-fg">{s.rating.toFixed(1)}</span>
                        {s.ratingCount > 0 && <span>({s.ratingCount.toLocaleString("en-IN")})</span>}
                      </span>
                    )}
                  </p>
                </div>
              </div>
              {s.description && <p className="mt-3 line-clamp-2 text-sm text-fg-muted">{s.description}</p>}
              <p className="mt-auto pt-4 text-sm">
                <strong className="tabular-nums">{s.productCount.toLocaleString("en-IN")}</strong>{" "}
                <span className="text-fg-muted">
                  {s.productCount === 1 ? "product" : "products"} · {s.inStockCount.toLocaleString("en-IN")} in stock
                </span>
              </p>
            </article>
          </li>
        ))}
      </ul>
    </div>
  );
}
