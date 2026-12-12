"use client";

import clsx from "clsx";
import { useFormContext, useWatch } from "react-hook-form";
import { checkboxClass, inputClass, textareaClass } from "@/components/ui/styles";
import { formatINR } from "@/lib/money";
import type { ProductInput } from "@/lib/products/schema";
import { aria, Counter, FieldShell, Section, useFieldId } from "./field";

/** Same wording the product page generates when the fields are left empty. */
export function defaultSeo(name: string, lowestTotal: number | null, offerCount: number) {
  const price = lowestTotal !== null ? ` from ${formatINR(lowestTotal)}` : "";
  return {
    title: `${name || "Product name"} price in India${price} · PCdailydeals`,
    description: `Compare ${name || "this product"} prices across ${offerCount} Indian shops${price}. See shipping, stock, a year of price history and similar products.`,
  };
}

export function SeoTab({ categoryPath, lowestTotal, offerCount }: { categoryPath: string; lowestTotal: number | null; offerCount: number }) {
  const f = useFieldId();
  const { register, control, formState: { errors } } = useFormContext<ProductInput>();
  const [name, slug, metaTitle, metaDescription, shortDescription, noindex, images, ogImageUrl] = useWatch({
    control,
    name: ["name", "slug", "metaTitle", "metaDescription", "shortDescription", "noindex", "images", "ogImageUrl"],
  });
  const def = defaultSeo(name, lowestTotal, offerCount);
  const title = metaTitle.trim() || def.title;
  const description = metaDescription.trim() || shortDescription.trim() || def.description;
  const og = ogImageUrl.trim() || images[0]?.medium;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
      <Section title="Search engines" description="Leave empty to use the generated text shown as the placeholder.">
        <div className="grid gap-5">
          <FieldShell id={f("p-meta-title")} label="Meta title" error={errors.metaTitle?.message} aside={<Counter value={metaTitle} max={70} soft={60} />}>
            <input {...aria(f("p-meta-title"), errors.metaTitle?.message)} {...register("metaTitle")} placeholder={def.title} className={inputClass} />
          </FieldShell>
          <FieldShell id={f("p-meta-desc")} label="Meta description" error={errors.metaDescription?.message} aside={<Counter value={metaDescription} max={170} soft={155} />}>
            <textarea {...aria(f("p-meta-desc"), errors.metaDescription?.message)} {...register("metaDescription")} placeholder={shortDescription.trim() || def.description} rows={3} className={textareaClass} />
          </FieldShell>
          <FieldShell id={f("p-canonical")} label="Canonical URL" error={errors.canonicalUrl?.message} hint="Only when another page is the main version of this one. Usually empty.">
            <input {...aria(f("p-canonical"), errors.canonicalUrl?.message, true)} {...register("canonicalUrl")} placeholder={`https://pcdailydeals.com/${categoryPath}/${slug}`} className={inputClass} />
          </FieldShell>
          <FieldShell id={f("p-og")} label="Social share image (Open Graph)" error={errors.ogImageUrl?.message} hint="Empty = the main product image. A full https:// address or a /path.">
            <input {...aria(f("p-og"), errors.ogImageUrl?.message, true)} {...register("ogImageUrl")} placeholder={images[0]?.medium ?? "/uploads/…"} className={inputClass} />
          </FieldShell>
          {images.length > 1 && (
            <div className="-mt-3 flex flex-wrap gap-2" role="group" aria-label="Use an uploaded image for sharing">
              {images.map((img) => (
                <OgPick key={img.id} src={img.thumb} url={img.medium} active={ogImageUrl === img.medium} />
              ))}
            </div>
          )}
          <label className={clsx("flex items-start gap-3 rounded-xl border p-3.5 text-sm", noindex ? "border-warn/40 bg-warn-soft" : "border-line")}>
            <input type="checkbox" {...register("noindex")} className={clsx(checkboxClass, "mt-0.5")} />
            <span>
              <span className="font-medium">Hide from search engines (noindex)</span>
              <span className="mt-0.5 block text-xs text-fg-muted">The page stays reachable for visitors, but Google is told not to list it and it is left out of the sitemap.</span>
            </span>
          </label>
        </div>
      </Section>

      <div className="grid content-start gap-6">
        <section aria-label="Google preview" className="rounded-2xl border border-line bg-white p-5 text-[#202124] dark:bg-[#202124] dark:text-[#e8eaed]">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-fg-muted">Google preview</p>
          {noindex ? (
            <p className="text-sm text-fg-muted">Not shown in search results (noindex).</p>
          ) : (
            <>
              <p className="truncate text-xs">pcdailydeals.com › {categoryPath || "category"} › {slug || "…"}</p>
              <p className="mt-1 line-clamp-1 text-lg leading-snug text-[#1a0dab] dark:text-[#8ab4f8]">{title}</p>
              <p className="mt-1 line-clamp-2 text-sm leading-normal text-[#4d5156] dark:text-[#bdc1c6]">{description}</p>
            </>
          )}
        </section>
        <section aria-label="Share preview" className="overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="grid aspect-[1.91/1] place-items-center bg-muted">
            {og ? (
              // eslint-disable-next-line @next/next/no-img-element -- preview of an arbitrary URL
              <img src={og} alt="" className="max-h-full object-contain" />
            ) : (
              <span className="text-xs text-fg-muted">No image yet</span>
            )}
          </div>
          <div className="border-t border-line p-3">
            <p className="text-[11px] uppercase text-fg-muted">pcdailydeals.com</p>
            <p className="line-clamp-1 text-sm font-semibold">{title}</p>
          </div>
        </section>
      </div>
    </div>
  );
}

function OgPick({ src, url, active }: { src: string; url: string; active: boolean }) {
  const { setValue } = useFormContext<ProductInput>();
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => setValue("ogImageUrl", active ? "" : url, { shouldDirty: true })}
      className={clsx("size-12 overflow-hidden rounded-lg border-2 bg-white", active ? "border-brand" : "border-line")}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- uploaded thumbnail */}
      <img src={src} alt="" className="size-full object-contain" />
    </button>
  );
}
