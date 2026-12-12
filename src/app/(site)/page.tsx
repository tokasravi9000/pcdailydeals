import Link from "next/link";
import { BellRing, ChartLine, ShieldCheck, Store, TrendingDown } from "lucide-react";
import { CategoryIcon } from "@/components/brand/category-icon";
import { ProductCard } from "@/components/product/product-card";
import { buttonClass } from "@/components/ui/button";
import { getMenu } from "@/lib/catalog/categories";
import { getHomeSections, getSiteStats } from "@/lib/catalog/queries";
import { getDeals } from "@/lib/deals/queries";
import { categoryIndex, getAllCategories, getAllSpecFields } from "@/lib/catalog/categories";
import { JsonLd } from "@/lib/seo/json-ld";
import { SITE } from "@/lib/site";

export const metadata = { alternates: { canonical: "/" } };

export default async function HomePage() {
  const [stats, tree, sections, day, week, all, allFields] = await Promise.all([
    getSiteStats(), getMenu(), getHomeSections(), getDeals("DAY"), getDeals("WEEK"), getAllCategories(), getAllSpecFields(),
  ]);
  const idx = categoryIndex(all);
  // Today's drops first; when there are few, this week's fill up the row.
  const seen = new Set<string>();
  const deals = [...day.deals, ...week.deals].filter((d) => !seen.has(d.id) && seen.add(d.id)).slice(0, 4);
  const categories = tree.flatMap((g) => g.children);

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebSite",
              "@id": `${SITE.url}/#website`,
              url: `${SITE.url}/`,
              name: SITE.name,
              inLanguage: "en-IN",
              publisher: { "@id": `${SITE.url}/#organization` },
              potentialAction: { "@type": "SearchAction", target: `${SITE.url}/search?q={search_term_string}`, "query-input": "required name=search_term_string" },
            },
            { "@type": "Organization", "@id": `${SITE.url}/#organization`, name: SITE.name, url: `${SITE.url}/`, logo: `${SITE.url}/icon.svg` },
          ],
        }}
      />
      <section className="relative overflow-hidden bg-ink text-white">
        <div className="pointer-events-none absolute -left-32 -top-32 size-[28rem] rounded-full bg-indigo-600/40 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-40 right-0 size-[30rem] rounded-full bg-cyan-500/25 blur-3xl" aria-hidden />
        <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-[1.3fr_1fr] lg:items-center">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-cyan-200">
              <span className="size-1.5 rounded-full bg-emerald-400" aria-hidden /> Prices from {stats.shops} Indian shops, updated daily
            </p>
            <h1 className="mt-5 text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
              Find the lowest price
              <br />
              <span className="bg-gradient-to-r from-indigo-300 via-violet-300 to-cyan-300 bg-clip-text text-transparent">
                before you buy.
              </span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-white/70 sm:text-lg">
              Compare graphics cards, processors, RAM, SSDs, laptops and software side by side — with shipping,
              stock and a full year of price history.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#categories" className="inline-flex h-12 items-center justify-center rounded-xl bg-white px-6 text-base font-semibold text-[#0b0d1d] transition-colors hover:bg-white/90">
                Browse categories
              </a>
              <Link href="/register" className={buttonClass("secondary", "lg", "border-white/20 bg-white/5 text-white hover:bg-white/10")}>
                Create free account
              </Link>
            </div>
          </div>
          <dl className="grid grid-cols-3 gap-3 lg:grid-cols-1">
            {[
              { label: "Products compared", value: stats.products.toLocaleString("en-IN"), Icon: ChartLine },
              { label: "Live shop offers", value: stats.offers.toLocaleString("en-IN"), Icon: Store },
              { label: "Shops", value: stats.shops.toLocaleString("en-IN"), Icon: ShieldCheck },
            ].map(({ label, value, Icon }) => (
              <div key={label} className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur lg:flex lg:items-center lg:gap-4">
                <Icon className="size-5 text-cyan-300 lg:size-6" aria-hidden />
                <div className="mt-2 lg:mt-0">
                  <dt className="text-xs text-white/60">{label}</dt>
                  <dd className="text-2xl font-bold tracking-tight">{value}</dd>
                </div>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section id="categories" className="mx-auto max-w-7xl scroll-mt-20 px-4 pt-14 sm:px-6">
        <h2 className="text-2xl font-bold tracking-tight">Shop by category</h2>
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {categories.map((c) => (
            <li key={c.id}>
              <Link
                href={c.path}
                className="flex h-full flex-col items-start gap-3 rounded-2xl border border-line bg-surface p-4 transition hover:border-brand/40 hover:shadow-md"
              >
                <span className="grid size-11 place-items-center rounded-xl bg-brand-soft text-brand">
                  <CategoryIcon icon={c.icon} className="size-5" />
                </span>
                <span className="text-sm font-semibold">{c.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {deals.length > 0 && (
        <section id="deals" className="mx-auto max-w-7xl scroll-mt-20 px-4 pt-14 sm:px-6">
          <div className="flex items-end justify-between gap-4">
            <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight">
              <TrendingDown className="size-5 text-deal" aria-hidden /> Price drops
            </h2>
            <Link href="/deals" className="shrink-0 text-sm font-semibold text-brand hover:underline">
              All deals →
            </Link>
          </div>
          <ul className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {deals.map((d) => {
              const cat = idx.byId.get(d.categoryId);
              return (
                <li key={d.id}>
                  <ProductCard
                    product={d}
                    fields={cat ? idx.specFieldsFor(cat, allFields).filter((f) => f.showInCard) : []}
                    icon={cat?.icon ?? null}
                    badge={`−${Math.round(d.dropPercent * 100)}%`}
                  />
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {sections.map((s) => (
        <section key={s.id} id={`cat-${s.slug}`} className="mx-auto max-w-7xl scroll-mt-20 px-4 pt-14 sm:px-6">
          <div className="flex items-end justify-between gap-4">
            <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight">
              <CategoryIcon icon={s.icon} className="size-5 text-brand" /> {s.name}
            </h2>
            <Link href={`/${s.slug}`} className="shrink-0 text-sm font-semibold text-brand hover:underline">
              View all {s.name.toLowerCase()} →
            </Link>
          </div>
          <ul className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {s.products.map((p) => (
              <li key={p.id}>
                <ProductCard product={p} fields={s.specFields} icon={s.icon} />
              </li>
            ))}
          </ul>
        </section>
      ))}

      <section className="mx-auto mt-16 max-w-7xl px-4 sm:px-6">
        <div className="flex flex-col items-start gap-4 rounded-3xl border border-line bg-surface p-8 sm:flex-row sm:items-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand">
            <BellRing className="size-6" aria-hidden />
          </span>
          <div className="flex-1">
            <h2 className="text-lg font-bold">Waiting for a better price?</h2>
            <p className="text-sm text-fg-muted">Press <strong>Price alert</strong> on any product and get one e-mail when it reaches your price. No account needed. With a free account you can also save products.</p>
          </div>
          <Link href="/register" className={buttonClass("primary", "md")}>
            Sign up free
          </Link>
        </div>
      </section>
    </>
  );
}
