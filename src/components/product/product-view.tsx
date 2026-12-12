import { Suspense } from "react";
import { ArrowDownRight, ArrowUpRight, ExternalLink, Info, TrendingDown } from "lucide-react";
import { CategoryIcon } from "@/components/brand/category-icon";
import { CompareToggle } from "@/components/compare/compare-ui";
import { ProductActions } from "@/components/product/product-actions";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { RelativeTime } from "@/components/ui/relative-time";
import { categoryIndex, getAllCategories, getAllSpecFields, type CategoryRow } from "@/lib/catalog/categories";
import { productPath } from "@/lib/catalog/paths";
import { getMoreFromBrand, getProductExtras, getSimilarProducts, type ProductPageData } from "@/lib/catalog/product";
import { formatSpec } from "@/lib/catalog/specs";
import { priceInsight, priceSummary } from "@/lib/catalog/summary";
import { formatINR } from "@/lib/money";
import { JsonLd } from "@/lib/seo/json-ld";

const SITE = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
import { ProductGallery } from "./gallery";
import { OffersList } from "./offers-list";
import { PriceHistoryChart } from "./price-history-chart";
import { ProductCard, type CardProduct } from "./product-card";
import { SpecsTable } from "./specs-table";

export async function ProductView({ category, data }: { category: CategoryRow; data: ProductPageData }) {
  const { product, offers, history } = data;
  const [all, allFields] = await Promise.all([getAllCategories(), getAllSpecFields()]);
  const idx = categoryIndex(all);
  const fields = idx.specFieldsFor(category, allFields);
  const specs = (product.specs ?? {}) as Record<string, unknown>;

  const [similarAll, extras] = await Promise.all([
    getSimilarProducts(product.id, category.id, fields.filter((f) => f.matchKey).map((f) => f.key), 8),
    getProductExtras(product.id, product.variantGroupId),
  ]);
  // Hand-picked products first; automatic suggestions fill up the rest without repeating them.
  const picked = new Set([...extras.related, ...extras.compatible].map((p) => p.id).concat(extras.variants.map((v) => v.id)));
  const similar = similarAll.filter((p) => !picked.has(p.id)).slice(0, 4);
  const fromBrand = product.brand
    ? await getMoreFromBrand(product.brand.id, [product.id, ...similar.map((s) => s.id), ...picked])
    : [];

  const inStock = offers.filter((o) => o.stock !== "OUT_OF_STOCK");
  const best = inStock[0] ?? offers[0] ?? null;
  const current = best?.total ?? product.lowestTotal;
  const insight = priceInsight(current, history);
  const summary = insight ? priceSummary(product.name, offers.length, best?.shop.name ?? null, insight) : [];
  const chips = fields
    .filter((f) => f.showInCard)
    .map((f) => formatSpec(f, specs[f.key]))
    .filter((v): v is string => Boolean(v));
  const url = productPath(category.slug, product.slug);
  const crumbs = [...idx.chain(category).map((c) => ({ name: c.name, href: idx.path(c) })), { name: product.name }];
  const cardFieldsFor = (p: CardProduct) => {
    const c = idx.bySlug.get(p.categorySlug);
    return c ? idx.specFieldsFor(c, allFields).filter((f) => f.showInCard) : [];
  };
  const ean = product.identifiers.find((i) => i.type === "EAN")?.value;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Product",
          name: product.name,
          ...(product.brand ? { brand: { "@type": "Brand", name: product.brand.name } } : {}),
          ...(product.model ? { model: product.model } : {}),
          ...(ean ? { gtin13: ean.slice(-13) } : {}),
          ...(extras.images.length
            ? { image: extras.images.map((i) => SITE + i.large) }
            : product.imageUrl
              ? { image: product.imageUrl.startsWith("/") ? SITE + product.imageUrl : product.imageUrl }
              : {}),
          ...(product.shortDescription ? { description: product.shortDescription } : {}),
          category: category.name,
          url: SITE + url,
          ...(offers.length
            ? {
                // Prices incl. GST and shipping, as shown on the page. Out-of-stock offers count only when nothing is in stock.
                offers: {
                  "@type": "AggregateOffer",
                  priceCurrency: "INR",
                  lowPrice: (Math.min(...(inStock.length ? inStock : offers).map((o) => o.total)) / 100).toFixed(2),
                  highPrice: (Math.max(...(inStock.length ? inStock : offers).map((o) => o.total)) / 100).toFixed(2),
                  offerCount: (inStock.length ? inStock : offers).length,
                  availability: inStock.length ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
                },
              }
            : {}),
        }}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [{ name: "Home", href: "/" }, ...crumbs].map((c, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: c.name,
            ...("href" in c && c.href ? { item: SITE + c.href } : { item: SITE + url }),
          })),
        }}
      />

      <Breadcrumbs items={crumbs} />

      {/* ── Hero ───────────────────────────────── */}
      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {extras.images.length > 0 ? (
          <ProductGallery images={extras.images} name={product.name} />
        ) : (
          <div className="grid aspect-square max-h-[28rem] place-items-center rounded-3xl border border-line bg-gradient-to-br from-muted to-brand-soft">
            {product.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- feed image of any origin
              <img src={product.imageUrl} alt={product.name} className="max-h-full object-contain p-8" />
            ) : (
              <CategoryIcon icon={category.icon} className="size-28 text-brand/30" />
            )}
          </div>
        )}

        <div className="flex flex-col">
          {product.brand && <p className="text-sm font-semibold uppercase tracking-wide text-accent">{product.brand.name}</p>}
          <h1 className="mt-1 text-2xl font-bold leading-tight tracking-tight sm:text-3xl">{product.name}</h1>
          {product.shortDescription && <p className="mt-2 text-fg-muted">{product.shortDescription}</p>}
          {chips.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {chips.map((c) => (
                <li key={c} className="rounded-lg bg-muted px-2 py-1 text-xs font-semibold text-fg-muted">
                  {c}
                </li>
              ))}
            </ul>
          )}

          {extras.variants.length > 1 && (
            <nav aria-label="Other versions" className="mt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-fg-muted">Versions</p>
              <ul className="mt-1.5 flex flex-wrap gap-2">
                {extras.variants.map((v) => (
                  <li key={v.id}>
                    {v.id === product.id ? (
                      <span aria-current="page" className="block rounded-xl border-2 border-brand bg-brand-soft px-3 py-1.5 text-sm font-semibold">
                        {variantLabel(v.name, extras.variants)}
                      </span>
                    ) : (
                      <a href={v.path} className="block rounded-xl border border-line px-3 py-1.5 text-sm hover:border-brand">
                        {variantLabel(v.name, extras.variants)}
                        {v.lowestTotal !== null && <span className="ml-1.5 text-xs text-fg-muted tabular-nums">{formatINR(v.lowestTotal)}</span>}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </nav>
          )}

          <div className="mt-6 rounded-3xl border border-line bg-surface p-5 shadow-sm">
            {current !== null ? (
              <>
                <p className="text-sm text-fg-muted">Lowest price{best ? ` at ${best.shop.name}` : ""}</p>
                <p className="mt-1 text-4xl font-bold tracking-tight tabular-nums">{formatINR(current)}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {insight?.isLowest365 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-best-soft px-2.5 py-1 text-xs font-bold text-best">
                      <TrendingDown className="size-3.5" aria-hidden /> Lowest price in a year
                    </span>
                  )}
                  {insight?.vsAvg90 != null && Math.abs(insight.vsAvg90) >= 0.02 && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                        insight.vsAvg90 < 0 ? "bg-best-soft text-best" : "bg-warn-soft text-warn"
                      }`}
                    >
                      {insight.vsAvg90 < 0 ? <ArrowDownRight className="size-3.5" aria-hidden /> : <ArrowUpRight className="size-3.5" aria-hidden />}
                      {Math.round(Math.abs(insight.vsAvg90) * 100)}% {insight.vsAvg90 < 0 ? "below" : "above"} 90-day average
                    </span>
                  )}
                  {product.lowestEver !== null && !insight?.isLowest365 && (
                    <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-fg-muted">
                      Lowest ever {formatINR(product.lowestEver)}
                    </span>
                  )}
                </div>
                <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                  {best && (
                    <a
                      href={`/api/go/${best.id}`}
                      target="_blank"
                      rel="sponsored nofollow noopener"
                      className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-brand px-5 font-semibold text-white hover:bg-brand-strong dark:text-ink"
                    >
                      Go to {best.shop.name} <ExternalLink className="size-4" aria-hidden />
                    </a>
                  )}
                  <a
                    href="#offers"
                    className="inline-flex h-12 flex-1 items-center justify-center rounded-xl border border-line px-5 font-semibold hover:bg-muted"
                  >
                    Compare {offers.length} {offers.length === 1 ? "offer" : "offers"}
                  </a>
                </div>
              </>
            ) : (
              <p className="text-sm text-fg-muted">No prices yet for this product.</p>
            )}
            {product.pricesUpdatedAt && (
              <p className="mt-4 text-xs text-fg-muted">
                Prices updated <RelativeTime iso={product.pricesUpdatedAt.toISOString()} />. Shop prices can change at any time.
              </p>
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Suspense
              fallback={
                <>
                  <span className="h-9 w-20 animate-pulse rounded-xl bg-muted" />
                  <span className="h-9 w-28 animate-pulse rounded-xl bg-muted" />
                </>
              }
            >
              <ProductActions product={product} path={productPath(category.slug, product.slug)} />
            </Suspense>
            <CompareToggle item={{ id: product.id, name: product.name, imageUrl: product.imageUrl }} />
          </div>
        </div>
      </div>

      {/* ── Offers ─────────────────────────────── */}
      <section id="offers" className="mt-14 scroll-mt-20" aria-labelledby="offers-title">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 id="offers-title" className="text-xl font-bold tracking-tight">
            Compare prices · {offers.length} {offers.length === 1 ? "shop" : "shops"}
          </h2>
          <p className="text-xs text-fg-muted">Sorted by total price incl. GST and shipping. In-stock offers first.</p>
        </div>
        <div className="mt-4">
          <OffersList offers={offers} isDigital={category.isDigital} />
        </div>
        <p className="mt-3 flex gap-1.5 text-xs leading-5 text-fg-muted">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          We may earn a commission when you buy through these links, at no extra cost to you. Payment never changes the
          order of offers. Prices are checked regularly but can change at the shop; the shop&apos;s price at checkout applies.
        </p>
      </section>

      {/* ── Price history ──────────────────────── */}
      <section className="mt-14" aria-labelledby="history-title">
        <h2 id="history-title" className="text-xl font-bold tracking-tight">
          Price history
        </h2>
        <p className="mt-1 text-sm text-fg-muted">Lowest in-stock price per day across all shops.</p>
        <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="rounded-3xl border border-line bg-surface p-5">
            <PriceHistoryChart
              productName={product.name}
              points={history.map((h) => ({ d: h.day.getTime(), p: h.lowestTotal }))}
            />
          </div>
          {summary.length > 0 && (
            <div className="rounded-3xl border border-line bg-surface p-5">
              <h3 className="font-semibold">Price summary</h3>
              <div className="mt-2 space-y-2 text-sm leading-6 text-fg-muted">
                {summary.map((s) => (
                  <p key={s}>{s}</p>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ── Description ────────────────────────── */}
      {product.description && (
        <section className="mt-14" aria-labelledby="about-title">
          <h2 id="about-title" className="text-xl font-bold tracking-tight">
            About this product
          </h2>
          {/* Sanitised with an allow-list when saved in the admin (lib/products/save.ts). */}
          <div className="rich-text mt-4 max-w-3xl leading-7" dangerouslySetInnerHTML={{ __html: product.description }} />
        </section>
      )}

      {/* ── Specs ──────────────────────────────── */}
      <section className="mt-14" aria-labelledby="specs-title">
        <h2 id="specs-title" className="text-xl font-bold tracking-tight">
          Specifications
        </h2>
        <div className="mt-4 rounded-3xl border border-line bg-surface p-5 sm:p-6">
          <SpecsTable fields={fields} specs={specs} />
        </div>
      </section>

      {/* ── Hand-picked relations ──────────────── */}
      {extras.compatible.length > 0 && (
        <section className="mt-14" aria-labelledby="compatible-title">
          <h2 id="compatible-title" className="text-xl font-bold tracking-tight">
            Compatible with
          </h2>
          <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {extras.compatible.map((p) => (
              <li key={p.id}>
                <ProductCard product={p} fields={cardFieldsFor(p)} icon={idx.bySlug.get(p.categorySlug)?.icon ?? null} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {extras.related.length > 0 && (
        <section className="mt-14" aria-labelledby="related-title">
          <h2 id="related-title" className="text-xl font-bold tracking-tight">
            You may also like
          </h2>
          <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {extras.related.map((p) => (
              <li key={p.id}>
                <ProductCard product={p} fields={cardFieldsFor(p)} icon={idx.bySlug.get(p.categorySlug)?.icon ?? null} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ── Related ────────────────────────────── */}
      {similar.length > 0 && (
        <section className="mt-14" aria-labelledby="similar-title">
          <h2 id="similar-title" className="text-xl font-bold tracking-tight">
            Similar products
          </h2>
          <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {similar.map((p) => (
              <li key={p.id}>
                <ProductCard product={p} fields={cardFieldsFor(p)} icon={idx.bySlug.get(p.categorySlug)?.icon ?? null} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {product.brand && fromBrand.length > 0 && (
        <section className="mt-14" aria-labelledby="brand-title">
          <h2 id="brand-title" className="text-xl font-bold tracking-tight">
            More from {product.brand.name}
          </h2>
          <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {fromBrand.map((p) => (
              <li key={p.id}>
                <ProductCard product={p} fields={cardFieldsFor(p)} icon={idx.bySlug.get(p.categorySlug)?.icon ?? null} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** "Samsung 990 Pro 2TB" among "… 1TB" / "… 4TB" → "2TB": the words not shared by every version. */
function variantLabel(name: string, all: { name: string }[]) {
  const sets = all.map((v) => new Set(v.name.toLowerCase().split(/\s+/)));
  const diff = name.split(/\s+/).filter((w) => !sets.every((s) => s.has(w.toLowerCase())));
  return diff.length && diff.length <= 4 ? diff.join(" ") : name;
}
