import Link from "next/link";
import { X } from "lucide-react";
import { formatINR } from "@/lib/money";
import { hrefFor, type FacetDef, type FilterState } from "@/lib/catalog/filters";

type Chip = { label: string; href: string };

export function ActiveFilters({
  base,
  state,
  defs,
  brands,
}: {
  base: string;
  state: FilterState;
  defs: FacetDef[];
  brands: { value: string; label: string }[];
}) {
  const reset = { ...state, page: 1 };
  const chips: Chip[] = [];
  const brandName = new Map(brands.map((b) => [b.value, b.label]));

  for (const b of state.brands) {
    chips.push({ label: brandName.get(b) ?? b, href: hrefFor(base, { ...reset, brands: state.brands.filter((x) => x !== b) }) });
  }
  if (state.inStock) chips.push({ label: "In stock", href: hrefFor(base, { ...reset, inStock: false }) });
  if (state.min !== undefined || state.max !== undefined) {
    const lo = state.min !== undefined ? formatINR(state.min * 100) : "any";
    const hi = state.max !== undefined ? formatINR(state.max * 100) : "any";
    chips.push({ label: `Price ${lo} – ${hi}`, href: hrefFor(base, { ...reset, min: undefined, max: undefined }) });
  }
  for (const d of defs) {
    if (d.kind === "values") {
      for (const v of state.values[d.key] ?? []) {
        const label = d.options.find((o) => o.value === v)?.label ?? v;
        const rest = (state.values[d.key] ?? []).filter((x) => x !== v);
        const values = { ...state.values };
        if (rest.length) values[d.key] = rest;
        else delete values[d.key];
        chips.push({ label: `${d.label}: ${label}`, href: hrefFor(base, { ...reset, values }) });
      }
    } else if (state.ranges[d.key]) {
      const r = state.ranges[d.key];
      const ranges = { ...state.ranges };
      delete ranges[d.key];
      chips.push({
        label: `${d.label}: ${r.min ?? "any"} – ${r.max ?? "any"}${d.unit ? ` ${d.unit}` : ""}`,
        href: hrefFor(base, { ...reset, ranges }),
      });
    }
  }
  if (!chips.length) return null;

  const clearAll = hrefFor(base, { brands: [], inStock: false, values: {}, ranges: {}, sort: state.sort, page: 1 });
  return (
    <div className="flex flex-wrap items-center gap-2">
      {chips.map((c) => (
        <Link
          key={c.label}
          href={c.href}
          scroll={false}
          className="inline-flex items-center gap-1.5 rounded-full border border-brand/30 bg-brand-soft py-1 pl-3 pr-2 text-xs font-semibold text-brand-strong hover:border-brand"
          aria-label={`Remove filter ${c.label}`}
        >
          {c.label}
          <X className="size-3.5" aria-hidden />
        </Link>
      ))}
      <Link href={clearAll} scroll={false} className="text-xs font-semibold text-fg-muted underline-offset-2 hover:text-fg hover:underline">
        Clear all
      </Link>
    </div>
  );
}
