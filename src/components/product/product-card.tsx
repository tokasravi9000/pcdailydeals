import Link from "next/link";
import { Store, TrendingDown } from "lucide-react";
import { CategoryIcon } from "@/components/brand/category-icon";
import { CompareToggle } from "@/components/compare/compare-ui";
import { productPath } from "@/lib/catalog/paths";
import { formatSpec, type SpecFieldLite } from "@/lib/catalog/specs";
import { formatINR } from "@/lib/money";

export type CardProduct = {
  id: string;
  slug: string;
  name: string;
  categorySlug: string;
  brandName: string | null;
  imageUrl: string | null;
  specs: Record<string, unknown>;
  lowestTotal: number | null;
  lowestEver: number | null;
  offerCount: number;
};

export function ProductCard({
  product,
  fields,
  icon,
  badge,
}: {
  product: CardProduct;
  fields: SpecFieldLite[];
  icon: string | null;
  /** Optional extra badge, e.g. "−12% vs 30-day avg". */
  badge?: string;
}) {
  const chips = fields
    .map((f) => formatSpec(f, product.specs[f.key]))
    .filter((v): v is string => Boolean(v))
    .slice(0, 3);
  const atLowest =
    product.lowestTotal !== null && product.lowestEver !== null && product.lowestTotal <= product.lowestEver;

  return (
    <article className="group relative flex h-full flex-col rounded-2xl border border-line bg-surface p-4 transition hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-lg hover:shadow-black/5">
      <div className="relative grid aspect-[4/3] place-items-center rounded-xl bg-gradient-to-br from-muted to-brand-soft">
        {product.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- feed images arrive with phase 2
          <img src={product.imageUrl} alt="" className="max-h-full object-contain" />
        ) : (
          <CategoryIcon icon={icon} className="size-14 text-brand/40 transition group-hover:scale-105" />
        )}
        <div className="absolute left-2 top-2 flex flex-col items-start gap-1">
          {atLowest && (
            <span className="inline-flex items-center gap-1 rounded-full bg-best px-2 py-0.5 text-[11px] font-bold text-white dark:text-ink">
              <TrendingDown className="size-3" aria-hidden /> Lowest ever
            </span>
          )}
          {badge && (
            <span className="rounded-full bg-deal px-2 py-0.5 text-[11px] font-bold text-white dark:text-ink">{badge}</span>
          )}
        </div>
        <CompareToggle variant="icon" item={{ id: product.id, name: product.name, imageUrl: product.imageUrl }} className="!absolute right-2 top-2" />
      </div>
      {product.brandName && (
        <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-accent">{product.brandName}</p>
      )}
      <h3 className="mt-1 line-clamp-2 text-sm font-semibold leading-snug text-fg">
        <Link href={productPath(product.categorySlug, product.slug)} className="after:absolute after:inset-0 after:rounded-2xl">
          {product.name}
        </Link>
      </h3>
      {chips.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1">
          {chips.map((c) => (
            <li key={c} className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-fg-muted">
              {c}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-auto flex items-end justify-between gap-2 pt-4">
        <div>
          <p className="text-[11px] text-fg-muted">from</p>
          <p className="text-lg font-bold tracking-tight text-fg">
            {product.lowestTotal !== null ? formatINR(product.lowestTotal) : "—"}
          </p>
        </div>
        <p className="inline-flex items-center gap-1 text-xs text-fg-muted">
          <Store className="size-3.5" aria-hidden />
          {product.offerCount} {product.offerCount === 1 ? "shop" : "shops"}
        </p>
      </div>
    </article>
  );
}
