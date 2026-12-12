"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useMemo, useState } from "react";
import { Checkbox, Field, FormResult, keepValuesOnSubmit, Select, SubmitButton } from "@/components/ui/form";
import { inputClass } from "@/components/ui/styles";
import type { FormState } from "@/lib/auth/validators";
import { FEED_FIELDS, FEED_FORMATS, type FeedFormat, type FieldMapping } from "@/lib/feeds/fields";
import { FEED_TEMPLATES } from "@/lib/feeds/templates";
import { findDuplicateRows, normalizeRow, readField, type RawRow } from "@/lib/feeds/normalize";
import { Download } from "lucide-react";
import { FEED_PRESETS } from "@/lib/feeds/presets";
import { saveMappingAction, saveSourceAction } from "./actions";
import { SCHEDULES } from "./schedules";

export type SourceFormValues = {
  id?: string;
  name: string;
  shopId: string;
  format: string;
  preset: string;
  delimiter: string;
  itemPath: string;
  priceUnit: string;
  inputMode: "file" | "url";
  url: string;
  fileName?: string;
  schedule: string;
  enabled: boolean;
};

const DELIMITERS = [
  { value: "auto", label: "Detect automatically" },
  { value: ",", label: "Comma ," },
  { value: ";", label: "Semicolon ;" },
  { value: "\\t", label: "Tab" },
  { value: "|", label: "Pipe |" },
];

export function SourceForm({
  initialValues,
  shops,
  redis,
}: {
  initialValues: SourceFormValues;
  shops: { value: string; label: string }[];
  redis: boolean;
}) {
  const [state, action, pending] = useActionState(saveSourceAction, {} as FormState);
  const isNew = !initialValues.id;
  const v = (k: keyof SourceFormValues) => state.values?.[k] ?? String(initialValues[k] ?? "");

  const [preset, setPreset] = useState(v("preset"));
  const [format, setFormat] = useState(v("format") || "csv");
  const [delimiter, setDelimiter] = useState(v("delimiter") || "auto");
  const [itemPath, setItemPath] = useState(v("itemPath"));
  const [mode, setMode] = useState(v("inputMode") || "file");
  const [shopId, setShopId] = useState(v("shopId"));
  const knownSchedule = SCHEDULES.some((s) => s.value === v("schedule"));
  const [schedule, setSchedule] = useState(knownSchedule ? v("schedule") : "custom");

  const presetInfo = FEED_PRESETS.find((p) => p.id === preset);
  const choosePreset = (id: string) => {
    setPreset(id);
    const p = FEED_PRESETS.find((x) => x.id === id);
    if (!p) return;
    setFormat(p.format);
    setDelimiter(p.delimiter ?? "auto");
    setItemPath(p.itemPath ?? "");
  };

  return (
    <form onSubmit={keepValuesOnSubmit(action)} className="space-y-6">
      <FormResult state={state} />
      {initialValues.id && <input type="hidden" name="id" value={initialValues.id} />}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" name="name" required maxLength={80} defaultValue={v("name")} errors={state.errors?.name} hint="For you, e.g. “Lamington Bits — CSV”." />
        <Select
          label="Shop"
          name="shopId"
          value={shopId}
          onChange={(e) => setShopId(e.target.value)}
          options={[{ value: "", label: "— Several shops (map a Shop name column) —" }, ...shops]}
          errors={state.errors?.shopId}
          hint="The shop every row of this feed belongs to."
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label="Preset"
          name="preset"
          value={preset}
          onChange={(e) => choosePreset(e.target.value)}
          options={[{ value: "", label: "— None —" }, ...FEED_PRESETS.map((p) => ({ value: p.id, label: p.label }))]}
          hint={presetInfo ? presetInfo.note : "Fills in the format and a starting field mapping."}
        />
        <Select label="Format" name="format" value={format} onChange={(e) => setFormat(e.target.value)} options={[...FEED_FORMATS]} errors={state.errors?.format} />
        {format === "csv" ? (
          <Select label="Column separator" name="delimiter" value={delimiter} onChange={(e) => setDelimiter(e.target.value)} options={DELIMITERS} errors={state.errors?.delimiter} />
        ) : (
          <>
            <input type="hidden" name="delimiter" value="auto" />
            <Field
              label={format === "xml" ? "Product element" : "Path to the product list"}
              name="itemPath"
              value={itemPath}
              onChange={(e) => setItemPath(e.target.value)}
              maxLength={120}
              spellCheck={false}
              errors={state.errors?.itemPath}
              hint={format === "xml" ? "The tag around one product: item (Google), offer (YML), product…" : "Dotted path to the array, e.g. items or data.products. Empty if the file is the array."}
            />
          </>
        )}
        <Select
          label="Prices in the feed are"
          name="priceUnit"
          defaultValue={v("priceUnit") || "rupees"}
          options={[
            { value: "rupees", label: "Rupees (1299 or ₹1,299.00)" },
            { value: "paise", label: "Paise (129900)" },
          ]}
        />
      </div>

      <fieldset className="rounded-xl border border-line p-4">
        <legend className="px-1 text-sm font-medium">Feed file</legend>
        <div className="mb-4 flex flex-wrap gap-4 text-sm">
          {(["file", "url"] as const).map((m) => (
            <label key={m} className="flex items-center gap-2">
              <input type="radio" name="inputMode" value={m} checked={mode === m} onChange={() => setMode(m)} className="accent-[var(--brand)]" />
              {m === "file" ? "Upload a file" : "Download from a URL"}
            </label>
          ))}
        </div>
        {mode === "file" ? (
          <div>
            <label htmlFor="f-file" className="mb-1.5 block text-sm font-medium">
              File {initialValues.fileName && <span className="font-normal text-fg-muted">(now: {initialValues.fileName})</span>}
            </label>
            <input
              id="f-file"
              name="file"
              type="file"
              accept=".csv,.tsv,.txt,.xml,.json,.gz"
              aria-invalid={state.errors?.file ? true : undefined}
              className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-muted file:px-3 file:py-2 file:text-sm file:font-semibold"
            />
            <p className="mt-1.5 text-xs text-fg-muted">CSV, XML or JSON, optionally .gz, up to 50 MB.{initialValues.fileName ? " Leave empty to keep the current file." : ""}</p>
            <TemplateLink format={format} preset={preset} onUsePreset={choosePreset} />
            {state.errors?.file?.map((e) => <p key={e} className="mt-1.5 text-xs font-medium text-danger">{e}</p>)}
          </div>
        ) : (
          <Field
            label="Feed URL"
            name="url"
            type="url"
            defaultValue={v("url")}
            maxLength={2000}
            spellCheck={false}
            errors={state.errors?.url}
            placeholder="https://"
            hint={<>Keep API keys out of the database: write <code className="font-mono">{"{env:MY_FEED_KEY}"}</code> in the URL and set MY_FEED_KEY in .env.</>}
          />
        )}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label="Schedule"
          name="schedule"
          value={schedule}
          onChange={(e) => setSchedule(e.target.value)}
          options={[...SCHEDULES, { value: "custom", label: "Custom (cron)…" }]}
          errors={schedule === "custom" ? undefined : state.errors?.schedule}
          hint={redis ? "India time (IST)." : "Schedules need Redis and the worker (npm run worker)."}
        />
        {schedule === "custom" && (
          <Field
            label="Cron expression"
            name="scheduleCustom"
            defaultValue={knownSchedule ? "" : v("schedule")}
            maxLength={60}
            spellCheck={false}
            errors={state.errors?.schedule}
            hint="minute hour day month weekday, e.g. 30 */4 * * *"
          />
        )}
      </div>

      <Checkbox label="Enabled" name="enabled" defaultChecked={state.values ? state.values.enabled === "on" : initialValues.enabled} hint="Disabled sources are skipped by the schedule; “Run now” still works." />
      {!isNew && preset && (
        <Checkbox label="Replace the field mapping with the preset's" name="applyPreset" hint="Only when you changed the preset. Your current mapping is overwritten." />
      )}

      <SubmitButton className="sm:w-auto" pending={pending} pendingText={mode === "file" ? "Uploading…" : "Saving…"}>
        {isNew ? "Create source" : "Save settings"}
      </SubmitButton>
    </form>
  );
}

/** "Download a template" for the chosen format; its columns match a preset exactly. */
function TemplateLink({ format, preset, onUsePreset }: { format: string; preset: string; onUsePreset: (id: string) => void }) {
  const t = FEED_TEMPLATES[format as FeedFormat] ?? FEED_TEMPLATES.csv;
  const p = FEED_PRESETS.find((x) => x.id === t.preset);
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-muted px-3 py-2 text-xs">
      <a href={`/admin/sources/templates/${t.file}`} download className="inline-flex items-center gap-1.5 font-semibold text-brand hover:underline">
        <Download className="size-3.5" aria-hidden /> Download {t.label}
      </a>
      <span className="text-fg-muted">
        Example rows with every column we read. Fill it with your products and upload it with the preset{" "}
        {preset === t.preset ? (
          <strong className="font-medium text-fg">{p?.label}</strong>
        ) : (
          <button type="button" onClick={() => onUsePreset(t.preset)} className="font-medium text-brand hover:underline">
            {p?.label} (use it)
          </button>
        )}
        .
      </span>
    </div>
  );
}

// ───────────── field mapping with live preview ─────────────

const fmt = (paise: number | null) =>
  paise === null ? "—" : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(paise / 100);

export function MappingEditor({
  sourceId,
  mapping: initialMapping,
  columns,
  rows,
  priceUnit,
}: {
  sourceId: string;
  mapping: FieldMapping;
  columns: string[];
  rows: RawRow[];
  priceUnit: "rupees" | "paise";
}) {
  const [state, action] = useActionState(saveMappingAction, {} as FormState);
  const [mapping, setMapping] = useState<FieldMapping>(initialMapping);
  const results = useMemo(() => rows.map((r, i) => normalizeRow(r, i + 1, mapping, { priceUnit })), [rows, mapping, priceUnit]);
  const dupes = useMemo(() => findDuplicateRows(results.map((r) => ("offer" in r ? r.offer : null))), [results]);
  const ok = results.filter((r) => "offer" in r).length - dupes.size;

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="id" value={sourceId} />
      <datalist id="feed-columns">
        {columns.map((c) => <option key={c} value={c} />)}
      </datalist>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-fg-muted">
            <tr>
              <th scope="col" className="w-48 py-2 pr-3 font-semibold">Our field</th>
              <th scope="col" className="py-2 pr-3 font-semibold">Feed column</th>
              <th scope="col" className="w-64 py-2 font-semibold">First row</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {FEED_FIELDS.map((f) => {
              const sample = rows[0] ? readField(rows[0], mapping[f.key]) : "";
              return (
                <tr key={f.key}>
                  <th scope="row" className="py-2 pr-3 text-left align-top font-medium">
                    <label htmlFor={`map-${f.key}`}>
                      {f.label}
                      {f.required && <span className="text-danger"> *</span>}
                    </label>
                    {"hint" in f && <p className="text-xs font-normal text-fg-muted">{f.hint}</p>}
                  </th>
                  <td className="py-2 pr-3 align-top">
                    <input
                      id={`map-${f.key}`}
                      name={`map:${f.key}`}
                      list="feed-columns"
                      value={mapping[f.key] ?? ""}
                      onChange={(e) => setMapping((m) => ({ ...m, [f.key]: e.target.value }))}
                      placeholder="not mapped"
                      spellCheck={false}
                      autoComplete="off"
                      className={`${inputClass} h-9 font-mono text-xs`}
                    />
                  </td>
                  <td className="max-w-64 truncate py-2 align-top text-xs text-fg-muted" title={sample}>
                    {sample || "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-fg-muted">
        Type a column name (suggestions list the feed&apos;s columns). <code className="font-mono">a|b</code> uses the first non-empty
        column; <code className="font-mono">=in stock</code> sets a fixed value for every row.
      </p>

      <FormResult state={state} />
      <SubmitButton className="sm:w-auto" pendingText="Saving…">Save field mapping</SubmitButton>

      {rows.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-semibold">
            Result for the first {rows.length} rows <span className="font-normal text-fg-muted">— {ok} OK, {rows.length - ok - dupes.size} with errors{dupes.size ? `, ${dupes.size} duplicate${dupes.size === 1 ? "" : "s"}` : ""}</span>
          </h3>
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full min-w-[720px] text-xs">
              <thead className="bg-muted/60 text-left text-fg-muted">
                <tr>
                  {["#", "Title", "Price", "Shipping", "Stock", "EAN", "Category"].map((h) => (
                    <th key={h} scope="col" className="px-2.5 py-2 font-semibold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {results.map((r, i) =>
                  dupes.has(i) ? (
                    <tr key={i} className="bg-warn-soft/60">
                      <td className="px-2.5 py-1.5 tabular-nums text-fg-muted">{i + 1}</td>
                      <td colSpan={6} className="px-2.5 py-1.5 font-medium text-warn">
                        Duplicate of row {dupes.get(i)!.of + 1} (same {dupes.get(i)!.by}) — will be skipped.
                      </td>
                    </tr>
                  ) : "offer" in r ? (
                    <tr key={i}>
                      <td className="px-2.5 py-1.5 tabular-nums text-fg-muted">{i + 1}</td>
                      <td className="max-w-72 truncate px-2.5 py-1.5" title={r.offer.title}>{r.offer.title}</td>
                      <td className="px-2.5 py-1.5 tabular-nums">{fmt(r.offer.price)}</td>
                      <td className="px-2.5 py-1.5 tabular-nums">{r.offer.shipping === null ? "shop default" : fmt(r.offer.shipping)}</td>
                      <td className="px-2.5 py-1.5">{r.offer.stock.replace(/_/g, " ").toLowerCase()}</td>
                      <td className="px-2.5 py-1.5 font-mono">{r.offer.ean ?? "—"}</td>
                      <td className="max-w-48 truncate px-2.5 py-1.5" title={r.offer.category ?? ""}>{r.offer.category ?? "—"}</td>
                    </tr>
                  ) : (
                    <tr key={i} className="bg-danger-soft/50">
                      <td className="px-2.5 py-1.5 tabular-nums text-fg-muted">{i + 1}</td>
                      <td colSpan={6} className="px-2.5 py-1.5 font-medium text-danger">{r.error.message}</td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </form>
  );
}

/** Refreshes the page every few seconds while an import is queued or running. */
export function AutoRefresh({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => router.refresh(), 2500);
    return () => clearInterval(id);
  }, [active, router]);
  return null;
}
