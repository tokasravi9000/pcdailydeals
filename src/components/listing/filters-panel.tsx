import { FilterForm } from "./filter-form";
import type { FacetDef, FilterState } from "@/lib/catalog/filters";

type Counts = { values: Record<string, Map<string, number>>; brands: Map<string, number>; inStock: number };

const VISIBLE_OPTIONS = 6;

function OptionList({
  name,
  options,
  selected,
  counts,
}: {
  name: string;
  options: { value: string; label: string }[];
  selected: string[];
  counts: Map<string, number> | undefined;
}) {
  const render = (o: { value: string; label: string }) => {
    const checked = selected.includes(o.value);
    const count = counts?.get(o.value) ?? 0;
    const disabled = !checked && count === 0;
    return (
      <li key={o.value}>
        <label className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-1.5 py-1 text-sm hover:bg-muted ${disabled ? "opacity-45" : ""}`}>
          <input
            type="checkbox"
            name={name}
            value={o.value}
            defaultChecked={checked}
            disabled={disabled}
            className="size-4 rounded border-line accent-[var(--brand)]"
          />
          <span className="flex-1">{o.label}</span>
          <span className="text-xs tabular-nums text-fg-muted">{count}</span>
        </label>
      </li>
    );
  };
  // Keep selected options visible even when they're past the fold.
  const head = options.slice(0, VISIBLE_OPTIONS);
  const tail = options.slice(VISIBLE_OPTIONS);
  const tailHasSelected = tail.some((o) => selected.includes(o.value));
  return (
    <>
      <ul className="space-y-0.5">{head.map(render)}</ul>
      {tail.length > 0 && (
        <details open={tailHasSelected} className="group">
          <summary className="mt-1 cursor-pointer list-none px-1.5 text-xs font-semibold text-brand [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">Show {tail.length} more</span>
            <span className="hidden group-open:inline">Show less</span>
          </summary>
          <ul className="mt-1 space-y-0.5">{tail.map(render)}</ul>
        </details>
      )}
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="border-t border-line py-4 first:border-t-0 first:pt-0">
      <legend className="mb-2 float-left w-full text-sm font-semibold">{title}</legend>
      <div className="clear-both">{children}</div>
    </fieldset>
  );
}

function RangeInputs({
  name,
  min,
  max,
  bounds,
  unit,
}: {
  name: { min: string; max: string };
  min?: number;
  max?: number;
  bounds: { min: number; max: number };
  unit?: string | null;
}) {
  const input =
    "h-10 w-full min-w-0 rounded-lg border border-line bg-surface px-2.5 text-sm tabular-nums focus:border-brand focus:outline-none";
  return (
    <div className="flex items-end gap-2">
      <label className="flex-1 text-xs text-fg-muted">
        Min{unit ? ` (${unit})` : ""}
        <input type="number" inputMode="numeric" min={0} name={name.min} defaultValue={min} placeholder={String(bounds.min)} className={`mt-1 ${input}`} />
      </label>
      <label className="flex-1 text-xs text-fg-muted">
        Max{unit ? ` (${unit})` : ""}
        <input type="number" inputMode="numeric" min={0} name={name.max} defaultValue={max} placeholder={String(bounds.max)} className={`mt-1 ${input}`} />
      </label>
      <button type="submit" className="h-10 rounded-lg border border-line px-3 text-sm font-semibold hover:bg-muted">
        Apply
      </button>
    </div>
  );
}

export function FiltersPanel({
  formId,
  action,
  defs,
  state,
  counts,
  brands,
  price,
}: {
  formId: string;
  action: string;
  defs: FacetDef[];
  state: FilterState;
  counts: Counts;
  brands: { value: string; label: string }[];
  price: { min: number; max: number } | null;
}) {
  return (
    <FilterForm id={formId} action={action} className="rounded-2xl border border-line bg-surface p-4">
      <Section title="Availability">
        <label className="flex cursor-pointer items-center gap-2.5 rounded-lg px-1.5 py-1 text-sm hover:bg-muted">
          <input type="checkbox" name="stock" value="1" defaultChecked={state.inStock} className="size-4 accent-[var(--brand)]" />
          <span className="flex-1">In stock only</span>
          <span className="text-xs tabular-nums text-fg-muted">{counts.inStock}</span>
        </label>
      </Section>

      {price && (
        <Section title="Price (₹, incl. shipping)">
          <RangeInputs name={{ min: "min", max: "max" }} min={state.min} max={state.max} bounds={price} />
        </Section>
      )}

      {brands.length > 1 && (
        <Section title="Brand">
          <OptionList name="brand" options={brands} selected={state.brands} counts={counts.brands} />
        </Section>
      )}

      {defs.map((d) => (
        <Section key={d.key} title={d.label}>
          {d.kind === "values" ? (
            <OptionList name={d.key} options={d.options} selected={state.values[d.key] ?? []} counts={counts.values[d.key]} />
          ) : (
            <RangeInputs
              name={{ min: `${d.key}_min`, max: `${d.key}_max` }}
              min={state.ranges[d.key]?.min}
              max={state.ranges[d.key]?.max}
              bounds={d.bounds}
              unit={d.unit}
            />
          )}
        </Section>
      ))}
      <noscript>
        <button type="submit" className="mt-2 h-10 w-full rounded-lg bg-brand text-sm font-semibold text-white">
          Apply filters
        </button>
      </noscript>
    </FilterForm>
  );
}
