"use client";

import { Loader2, Plus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { buttonClass } from "@/components/ui/button";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { inputClass, selectClass } from "@/components/ui/styles";
import type { ProductInput } from "@/lib/products/schema";
import { searchProductsAction } from "../actions";
import { aria, FieldShell, Section, useFieldId } from "./field";

type Found = Awaited<ReturnType<typeof searchProductsAction>>[number];

export function RelationsTab({ variantGroups }: { variantGroups: { id: string; name: string }[] }) {
  const f = useFieldId();
  const { register, control, formState: { errors } } = useFormContext<ProductInput>();
  const variantGroupId = useWatch({ control, name: "variantGroupId" });

  return (
    <div className="grid gap-6">
      <RelationList
        name="related"
        title="Related products"
        description="Shown as “You may also like” on this product's page (one way)."
        max={24}
      />
      <RelationList
        name="compatible"
        title="Compatible with"
        description="Parts that work together, e.g. a CPU and its motherboards. Stored both ways: the other product links back here."
        max={48}
      />
      <Section title="Variants" description="Group the same model in other configurations (16 GB / 32 GB, colours…). The product page lets visitors switch between them.">
        <div className="grid gap-5 sm:grid-cols-2">
          <FieldShell id={f("p-variant")} label="Variant group" error={errors.variantGroupId?.message}>
            <select {...aria(f("p-variant"), errors.variantGroupId?.message)} {...register("variantGroupId")} className={selectClass}>
              <option value="">No variants</option>
              {variantGroups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              <option value="new">+ New group…</option>
            </select>
          </FieldShell>
          {variantGroupId === "new" && (
            <FieldShell id={f("p-variant-name")} label="New group name" error={errors.variantGroupName?.message} hint="e.g. “Samsung 990 Pro (all capacities)”.">
              <input {...aria(f("p-variant-name"), errors.variantGroupName?.message, true)} {...register("variantGroupName")} className={inputClass} />
            </FieldShell>
          )}
        </div>
      </Section>
    </div>
  );
}

function RelationList({ name, title, description, max }: { name: "related" | "compatible"; title: string; description: string; max: number }) {
  const { control, getValues } = useFormContext<ProductInput>();
  const { fields, append, remove } = useFieldArray({ control, name, keyName: "_k" });
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Found[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (query.trim().length < 2) return;
    let stale = false;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const r = await searchProductsAction(query, getValues("id"));
        if (!stale) setResults(r);
      } finally {
        if (!stale) setLoading(false);
      }
    }, 250);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [query, getValues]);

  const chosen = new Set(fields.map((f) => f.id));
  const shown = query.trim().length < 2 ? [] : results.filter((r) => !chosen.has(r.id));

  return (
    <Section title={title} description={description}>
      {fields.length > 0 ? (
        <ul className="mb-4 flex flex-wrap gap-2">
          {fields.map((f, i) => (
            <li key={f._k} className="flex max-w-full items-center gap-1.5 rounded-lg border border-line bg-muted/50 py-1 pl-3 pr-1 text-sm">
              <span className="truncate">{f.name}</span>
              <button type="button" onClick={() => remove(i)} className="rounded p-1 text-fg-muted hover:bg-danger-soft hover:text-danger" aria-label={`Remove ${f.name}`}>
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-4 text-sm text-fg-muted">None yet.</p>
      )}
      <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQuery(""); }}>
        <PopoverTrigger asChild>
          <button type="button" className={buttonClass("secondary", "sm")} disabled={fields.length >= max}>
            <Plus className="size-4" aria-hidden /> Add product
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-[min(32rem,calc(100vw-2rem))] p-0">
          <Command shouldFilter={false}>
            <CommandInput placeholder="Search products by name…" value={query} onValueChange={setQuery} />
            <CommandList>
              {loading && <div className="flex items-center gap-2 px-3 py-2 text-xs text-fg-muted"><Loader2 className="size-3.5 animate-spin" aria-hidden /> Searching…</div>}
              <CommandEmpty>{query.trim().length < 2 ? "Type at least 2 letters." : loading ? " " : "No products found."}</CommandEmpty>
              {shown.map((r) => (
                <CommandItem
                  key={r.id}
                  value={r.id}
                  onSelect={() => {
                    append({ id: r.id, name: r.name, path: r.path });
                    setQuery("");
                    setOpen(false);
                  }}
                >
                  <span className="min-w-0 flex-1 truncate">{r.name}</span>
                  <span className="shrink-0 text-xs text-fg-muted">{r.category}{r.status !== "PUBLISHED" ? ` · ${r.status.toLowerCase()}` : ""}</span>
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </Section>
  );
}
