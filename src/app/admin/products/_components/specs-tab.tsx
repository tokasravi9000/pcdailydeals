"use client";

import { Controller, useFormContext, useWatch } from "react-hook-form";
import { checkboxClass, inputClass, selectClass } from "@/components/ui/styles";
import type { ProductInput, SpecFieldDef } from "@/lib/products/schema";
import { FieldShell, Section, useFieldId } from "./field";

const asText = (v: unknown) => (v === null || v === undefined ? "" : Array.isArray(v) ? v.join(", ") : String(v));

/** One input per spec field of the chosen category. Required fields are enforced when publishing. */
export function SpecsTab({ fields }: { fields: SpecFieldDef[] | null }) {
  const fid = useFieldId();
  const { control, formState: { errors }, setValue } = useFormContext<ProductInput>();
  const specs = useWatch({ control, name: "specs" });
  const specErrors = (errors.specs ?? {}) as Record<string, { message?: string } | undefined>;

  if (!fields) return <p className="rounded-2xl border border-line bg-surface p-6 text-sm text-fg-muted">Pick a category on the Basic info tab first: the specs depend on it.</p>;
  if (fields.length === 0)
    return <p className="rounded-2xl border border-line bg-surface p-6 text-sm text-fg-muted">This category has no spec template yet. Add fields under Categories → edit → Spec fields.</p>;

  const known = new Set(fields.map((f) => f.key));
  const orphans = Object.entries(specs ?? {}).filter(([k, v]) => !known.has(k) && asText(v) !== "");
  const groups = new Map<string, SpecFieldDef[]>();
  for (const f of fields) groups.set(f.group ?? "General", [...(groups.get(f.group ?? "General") ?? []), f]);

  return (
    <div className="grid gap-6">
      {[...groups].map(([group, list]) => (
        <Section key={group} title={group}>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((f) => {
              const id = fid(`spec-${f.key}`);
              const error = specErrors[f.key]?.message;
              const label = f.unit ? `${f.label} (${f.unit})` : f.label;
              return (
                <Controller
                  key={f.key}
                  control={control}
                  name={`specs.${f.key}`}
                  render={({ field }) => {
                    const common = { id, "aria-invalid": error ? true : undefined, "aria-describedby": error ? `${id}-error` : undefined } as const;
                    let input: React.ReactNode;
                    switch (f.type) {
                      case "NUMBER":
                        input = <input {...common} inputMode="decimal" className={inputClass} value={asText(field.value)} onChange={(e) => field.onChange(e.target.value)} onBlur={field.onBlur} />;
                        break;
                      case "ENUM":
                        input = (
                          <select {...common} className={selectClass} value={asText(field.value)} onChange={(e) => field.onChange(e.target.value)} onBlur={field.onBlur}>
                            <option value="">—</option>
                            {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
                            {field.value && !f.options.includes(asText(field.value)) && <option value={asText(field.value)}>{asText(field.value)} (not in list)</option>}
                          </select>
                        );
                        break;
                      case "BOOLEAN":
                        input = (
                          <select {...common} className={selectClass} value={field.value === true ? "true" : field.value === false ? "false" : ""} onChange={(e) => field.onChange(e.target.value === "" ? "" : e.target.value === "true")}>
                            <option value="">Unknown</option>
                            <option value="true">Yes</option>
                            <option value="false">No</option>
                          </select>
                        );
                        break;
                      case "MULTI": {
                        const cur = Array.isArray(field.value) ? field.value : field.value ? [String(field.value)] : [];
                        input = (
                          <div id={id} role="group" aria-describedby={error ? `${id}-error` : undefined} className="flex flex-wrap gap-1.5 rounded-xl border border-line p-2">
                            {f.options.map((o) => (
                              <label key={o} className="flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-sm hover:bg-muted has-[:checked]:bg-brand-soft">
                                <input
                                  type="checkbox"
                                  className={checkboxClass}
                                  checked={cur.includes(o)}
                                  onChange={(e) => field.onChange(e.target.checked ? [...cur, o] : cur.filter((x) => x !== o))}
                                />
                                {o}
                              </label>
                            ))}
                          </div>
                        );
                        break;
                      }
                      default:
                        input = <input {...common} className={inputClass} value={asText(field.value)} onChange={(e) => field.onChange(e.target.value)} onBlur={field.onBlur} />;
                    }
                    return (
                      <FieldShell id={id} label={label} required={f.required} error={error} className={f.type === "MULTI" ? "sm:col-span-2 lg:col-span-3" : undefined}>
                        {input}
                      </FieldShell>
                    );
                  }}
                />
              );
            })}
          </div>
        </Section>
      ))}
      <p className="text-xs text-fg-muted"><span className="text-danger">*</span> Required to publish. Drafts can be saved with gaps.</p>
      {orphans.length > 0 && (
        <Section title="Not in this category" description="These values came from another category or an old template. They are removed when you save.">
          <ul className="flex flex-wrap gap-2 text-sm">
            {orphans.map(([k, v]) => (
              <li key={k} className="flex items-center gap-2 rounded-lg bg-muted px-2.5 py-1">
                <span className="font-mono text-xs">{k}</span> {asText(v)}
                <button type="button" className="text-xs text-fg-muted hover:text-danger" onClick={() => setValue(`specs.${k}`, null, { shouldDirty: true })} aria-label={`Clear ${k}`}>
                  ×
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
