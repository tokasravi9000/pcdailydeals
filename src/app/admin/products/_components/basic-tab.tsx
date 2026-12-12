"use client";

import { CheckCircle2 } from "lucide-react";
import { Controller, useFormContext, useWatch } from "react-hook-form";
import { inputClass, selectClass, textareaClass } from "@/components/ui/styles";
import { normalizeGtin } from "@/lib/feeds/normalize";
import type { ProductFormOptions } from "@/lib/products/load";
import type { ProductInput } from "@/lib/products/schema";
import { slugify } from "@/lib/slug";
import { BrandCombobox } from "./brand-combobox";
import { DuplicateWarning } from "./duplicate-warning";
import { aria, Counter, FieldShell, Section, useFieldId } from "./field";
import { RichTextEditor } from "./rich-text";

export function BasicTab({
  options,
  brands,
  onBrandCreated,
  slugFollowsName,
  setSlugFollowsName,
  categoryPath,
}: {
  options: ProductFormOptions;
  brands: { id: string; name: string }[];
  onBrandCreated: (b: { id: string; name: string }) => void;
  slugFollowsName: boolean;
  setSlugFollowsName: (v: boolean) => void;
  categoryPath: string;
}) {
  const f = useFieldId();
  const { register, control, setValue, formState: { errors } } = useFormContext<ProductInput>();
  const [ean, shortDescription, slug] = useWatch({ control, name: ["ean", "shortDescription", "slug"] });
  const gtin = ean.trim() ? normalizeGtin(ean) : null;
  const nameReg = register("name", {
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      if (slugFollowsName) setValue("slug", slugify(e.target.value).slice(0, 120), { shouldDirty: true, shouldValidate: Boolean(errors.slug) });
    },
  });

  return (
    <div className="grid gap-6">
      <Section title="Product">
        <div className="grid gap-5">
          <FieldShell id={f("p-name")} label="Name" required error={errors.name?.message} hint="Brand + model + key variant, e.g. “ASUS TUF Gaming GeForce RTX 5070 Ti OC 16GB”.">
            <input {...aria(f("p-name"), errors.name?.message, true)} {...nameReg} className={inputClass} autoComplete="off" />
          </FieldShell>

          <FieldShell
            id={f("p-slug")}
            label="URL slug"
            required
            error={errors.slug?.message}
            hint={<>pcdailydeals.com/{categoryPath || "category"}/<strong className="text-fg">{slug || "…"}</strong></>}
            aside={
              !slugFollowsName && (
                <button type="button" className="text-xs font-medium text-brand hover:underline" onClick={() => setSlugFollowsName(true)}>
                  Follow the name
                </button>
              )
            }
          >
            <input
              {...aria(f("p-slug"), errors.slug?.message, true)}
              {...register("slug", { onChange: () => setSlugFollowsName(false) })}
              className={`${inputClass} font-mono`}
              autoComplete="off"
              spellCheck={false}
            />
          </FieldShell>

          <div className="grid gap-5 sm:grid-cols-2">
            <FieldShell id={f("p-category")} label="Category" required error={errors.categoryId?.message} hint="Changing it keeps the specs whose keys exist in the new category.">
              <select
                {...aria(f("p-category"), errors.categoryId?.message, true)}
                {...register("categoryId", {
                  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => {
                    const c = options.categories.find((x) => x.id === e.target.value);
                    if (c) setValue("type", c.isDigital ? "DIGITAL" : "PHYSICAL", { shouldDirty: true });
                  },
                })}
                className={selectClass}
              >
                <option value="">Pick a category…</option>
                {options.categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </FieldShell>

            <FieldShell id={f("p-brand")} label="Brand" error={errors.brandId?.message} hint="Type to search; add a missing brand right here.">
              <Controller
                control={control}
                name="brandId"
                render={({ field }) => (
                  <BrandCombobox id={f("p-brand")} value={field.value} onChange={field.onChange} brands={brands} onBrandCreated={onBrandCreated} />
                )}
              />
            </FieldShell>
          </div>

          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Product type</legend>
            <div className="flex flex-wrap gap-2">
              {(["PHYSICAL", "DIGITAL"] as const).map((t) => (
                <label key={t} className="flex cursor-pointer items-center gap-2 rounded-xl border border-line px-3.5 py-2.5 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
                  <input type="radio" value={t} {...register("type")} className="accent-[var(--brand)]" />
                  {t === "PHYSICAL" ? "Physical (shipped)" : "Digital (key, licence, subscription)"}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </Section>

      <Section title="Identifiers" description="Used to match shop feeds to this product automatically. Each EAN and MPN can belong to only one product.">
        <div className="grid gap-5 sm:grid-cols-3">
          <FieldShell
            id={f("p-ean")}
            label="EAN / GTIN"
            error={errors.ean?.message}
            hint={gtin ? <span className="inline-flex items-center gap-1 text-best"><CheckCircle2 className="size-3.5" aria-hidden /> Valid · stored as {gtin}</span> : "8, 12, 13 or 14 digits (barcode)."}
          >
            <input {...aria(f("p-ean"), errors.ean?.message, true)} {...register("ean")} inputMode="numeric" className={`${inputClass} font-mono`} autoComplete="off" />
          </FieldShell>
          <FieldShell id={f("p-mpn")} label="MPN (part number)" error={errors.mpn?.message} hint="As printed by the brand, e.g. 90YV0M90-M0NA00.">
            <input {...aria(f("p-mpn"), errors.mpn?.message, true)} {...register("mpn")} className={`${inputClass} font-mono`} autoComplete="off" />
          </FieldShell>
          <FieldShell id={f("p-model")} label="Model" error={errors.model?.message} hint="Short model name, e.g. RTX 5070 Ti.">
            <input {...aria(f("p-model"), errors.model?.message, true)} {...register("model")} className={inputClass} autoComplete="off" />
          </FieldShell>
        </div>
        <div className="mt-5">
          <DuplicateWarning />
        </div>
      </Section>

      <Section title="Description">
        <div className="grid gap-5">
          <FieldShell
            id={f("p-short")}
            label="Short description"
            error={errors.shortDescription?.message}
            hint="One sentence for product cards and search results."
            aside={<Counter value={shortDescription} max={160} soft={140} />}
          >
            <textarea {...aria(f("p-short"), errors.shortDescription?.message, true)} {...register("shortDescription")} rows={2} className={textareaClass} style={{ minHeight: "4.5rem" }} />
          </FieldShell>
          <FieldShell id={f("p-description")} label="Full description" error={errors.description?.message}>
            <Controller
              control={control}
              name="description"
              render={({ field }) => <RichTextEditor id={f("p-description")} value={field.value} onChange={field.onChange} invalid={Boolean(errors.description)} />}
            />
          </FieldShell>
        </div>
      </Section>

      <Section title="Publishing">
        <div className="grid gap-5 sm:grid-cols-2">
          <FieldShell id={f("p-status")} label="Status" error={errors.status?.message} hint="Only published products appear on the site.">
            <select {...aria(f("p-status"), errors.status?.message, true)} {...register("status")} className={selectClass}>
              <option value="DRAFT">Draft</option>
              <option value="PUBLISHED">Published</option>
              <option value="ARCHIVED">Archived (hidden, URL kept)</option>
            </select>
          </FieldShell>
          <FieldShell id={f("p-released")} label="Release date" error={errors.releasedAt?.message} hint="Optional. Used for “newest” sorting.">
            <input type="date" {...aria(f("p-released"), errors.releasedAt?.message, true)} {...register("releasedAt")} className={inputClass} />
          </FieldShell>
        </div>
      </Section>
    </div>
  );
}
