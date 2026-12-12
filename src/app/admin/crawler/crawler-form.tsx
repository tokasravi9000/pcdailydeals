"use client";

import clsx from "clsx";
import { AlertTriangle, Clock } from "lucide-react";
import Link from "next/link";
import { useActionState, useId, useMemo, useState } from "react";
import { Field, FormResult, keepValuesOnSubmit, Select } from "@/components/ui/form";
import { checkboxClass, labelClass, textareaClass } from "@/components/ui/styles";
import type { FormState } from "@/lib/auth/validators";
import { checkUrlLines, CRAWLER_SCHEDULES, estimateRun, URL_PROBLEM } from "@/lib/crawler/schemas";
import { saveCrawlerAction } from "./actions";
import { Switch } from "./domain-form";
import { Submit } from "./submit";
import { minutes } from "./util";

export type CrawlerValues = {
  id?: string;
  name: string;
  shopId: string;
  urls: string;
  priceSelector: string;
  stockSelector: string;
  shippingSelector: string;
  titleSelector: string;
  browser: boolean;
  schedule: string;
  enabled: boolean;
};

export const EMPTY_CRAWLER: CrawlerValues = {
  name: "", shopId: "", urls: "", priceSelector: "", stockSelector: "", shippingSelector: "", titleSelector: "", browser: false, schedule: "", enabled: true,
};

export function CrawlerForm({
  initial,
  shops,
  domains,
  redis,
  browserAvailable,
  disabled,
}: {
  initial: CrawlerValues;
  shops: { value: string; label: string }[];
  /** Allowed domains with their delay in seconds. */
  domains: { domain: string; delaySec: number }[];
  redis: boolean;
  browserAvailable: boolean;
  disabled?: boolean;
}) {
  const [state, action, pending] = useActionState(saveCrawlerAction, {} as FormState);
  const isNew = !initial.id;
  const v = (k: keyof CrawlerValues) => state.values?.[k] ?? String(initial[k] ?? "");
  const checked = (k: "browser" | "enabled") => (state.values ? state.values[k] === "on" : initial[k]);
  const known = CRAWLER_SCHEDULES.some((s) => s.value === v("schedule"));
  const [schedule, setSchedule] = useState(known ? v("schedule") : "custom");
  const [shopId, setShopId] = useState(v("shopId"));
  const [urls, setUrls] = useState(v("urls"));
  const [browser, setBrowser] = useState(checked("browser"));
  const hasSelectors = ["priceSelector", "stockSelector", "shippingSelector", "titleSelector"].some((k) => v(k as keyof CrawlerValues));
  const urlsId = useId();

  const allowedHosts = useMemo(() => new Set(domains.map((d) => d.domain)), [domains]);
  const delays = useMemo(() => new Map(domains.map((d) => [d.domain, d.delaySec])), [domains]);
  const check = useMemo(() => checkUrlLines(urls, allowedHosts), [urls, allowedHosts]);
  const est = useMemo(() => estimateRun(check.urls, delays), [check.urls, delays]);
  const delayText = est.minDelay === est.maxDelay ? `${est.minDelay}` : `${est.minDelay}–${est.maxDelay}`;

  /** Drop duplicate lines (same page) when leaving the box; bad lines stay so they can be fixed. */
  const dedupe = () => {
    if (!check.duplicates) return;
    const drop = new Set(check.lines.filter((l) => l.status === "duplicate").map((l) => l.line));
    setUrls(urls.split(/\r?\n/).filter((_, i) => !drop.has(i + 1)).join("\n"));
  };

  return (
    <form onSubmit={keepValuesOnSubmit(action)} className="space-y-6">
      <FormResult state={state} />
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <fieldset disabled={disabled} className="space-y-6 disabled:opacity-60">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" name="name" required maxLength={80} defaultValue={v("name")} placeholder="ShopName — GPUs" errors={state.errors?.name} hint="For you; shown in the lists." />
          <Select
            label="Shop"
            name="shopId"
            required
            value={shopId}
            onChange={(e) => setShopId(e.target.value)}
            options={[{ value: "", label: "— Choose —" }, ...shops]}
            errors={state.errors?.shopId}
            hint={
              <>
                The shop these pages belong to. Missing?{" "}
                <Link href="/admin/shops/new" className="font-medium text-brand hover:underline">Add shop</Link>
              </>
            }
          />
        </div>

        <div>
          <label htmlFor={urlsId} className={labelClass}>Product pages <span className="text-danger">*</span></label>
          <textarea
            id={urlsId}
            name="urls"
            rows={8}
            required
            spellCheck={false}
            value={urls}
            onChange={(e) => setUrls(e.target.value)}
            onBlur={dedupe}
            aria-invalid={check.problems.length || state.errors?.urls ? true : undefined}
            aria-describedby={`${urlsId}-info`}
            placeholder={"https://shopname.in/product/rtx-5070\nhttps://shopname.in/product/ryzen-7-9700x"}
            className={clsx(textareaClass, "font-mono text-[13px]", check.problems.length > 0 && "border-danger")}
          />
          <div id={`${urlsId}-info`} className="mt-1.5 space-y-1.5 text-xs">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-fg-muted">
              <span className="font-semibold text-fg">{check.urls.length} URL{check.urls.length === 1 ? "" : "s"}</span>
              {check.duplicates > 0 && <span>{check.duplicates} duplicate{check.duplicates === 1 ? "" : "s"} (removed when you leave the box)</span>}
              {check.urls.length > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="size-3.5" aria-hidden /> ≈ {minutes(est.seconds)} per run (at least {delayText} seconds between pages)
                </span>
              )}
            </p>
            <p className="text-fg-muted">One address per line. Each page becomes one offer of the shop; the product is matched by EAN, part number or name.</p>
            {check.problems.length > 0 && (
              <ul className="max-h-40 space-y-0.5 overflow-y-auto rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 font-medium text-danger" aria-live="polite">
                {check.problems.slice(0, 50).map((p) => (
                  <li key={p.line} className="break-all">
                    Line {p.line}: {URL_PROBLEM[p.status as "not-url" | "not-allowed"]}
                    {p.status === "not-allowed" && p.host ? ` (${p.host}${allowedHosts.has(p.host.replace(/^www\./, "")) || allowedHosts.has(`www.${p.host}`) ? " — www counts as a different domain" : ""})` : ""} —{" "}
                    <span className="font-mono font-normal">{p.text.slice(0, 80)}</span>
                  </li>
                ))}
                {check.problems.length > 50 && <li>… and {check.problems.length - 50} more</li>}
              </ul>
            )}
            {state.errors?.urls?.map((e) => <p key={e} className="font-medium text-danger">{e}</p>)}
          </div>
        </div>

        <details open={hasSelectors} className="group rounded-xl border border-line">
          <summary className="cursor-pointer list-none px-4 py-3 text-sm font-semibold marker:hidden">
            <span className="mr-1.5 inline-block transition-transform group-open:rotate-90" aria-hidden>›</span>
            Advanced: selectors
          </summary>
          <div className="space-y-4 border-t border-line px-4 py-4">
            <p className="text-xs text-fg-muted">
              Leave empty at first. The crawler reads the price from the page&apos;s built-in product data. Fill these in only if a run reports that it couldn&apos;t find the price.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Price" name="priceSelector" maxLength={300} spellCheck={false} placeholder=".price-now" defaultValue={v("priceSelector")} errors={state.errors?.priceSelector} hint="Where the price sits on the page (CSS), not the price itself. Usually leave empty." />
              <Field label="Stock" name="stockSelector" maxLength={300} spellCheck={false} placeholder=".availability" defaultValue={v("stockSelector")} errors={state.errors?.stockSelector} hint="Text such as “In stock” / “Sold out”." />
              <Field label="Shipping" name="shippingSelector" maxLength={300} spellCheck={false} placeholder=".shipping" defaultValue={v("shippingSelector")} errors={state.errors?.shippingSelector} hint="“Free” or an amount." />
              <Field label="Product name" name="titleSelector" maxLength={300} spellCheck={false} placeholder="h1" defaultValue={v("titleSelector")} errors={state.errors?.titleSelector} hint="Used for matching only." />
            </div>
          </div>
        </details>

        <div className="space-y-2">
          <Switch name="browser" label="Render pages in a browser" checked={browser} onChange={setBrowser} hint="Only for shops that show the price with JavaScript. Needs Playwright on the server." />
          {!browserAvailable && (
            <p className={clsx("ml-14 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold", browser ? "bg-danger-soft text-danger" : "bg-warn-soft text-warn")}>
              <AlertTriangle className="size-3.5" aria-hidden /> Playwright is not installed on this server{browser ? ": these pages will fail" : ""}
            </p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Select
              label="Schedule"
              name="schedule"
              value={schedule}
              onChange={(e) => setSchedule(e.target.value)}
              options={[...CRAWLER_SCHEDULES, ...(known ? [] : [{ value: "custom", label: "Custom (cron)…" }])]}
              errors={schedule === "custom" ? undefined : state.errors?.schedule}
              hint="Optional, India time. Every 6 hours is plenty."
            />
            {!redis && (
              <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-md bg-warn-soft px-2 py-1 text-xs font-semibold text-warn">
                <AlertTriangle className="size-3.5" aria-hidden /> Schedules need Redis and the worker (npm run worker).
              </p>
            )}
          </div>
          {schedule === "custom" && (
            <Field label="Cron expression" name="scheduleCustom" defaultValue={known ? "" : v("schedule")} maxLength={60} spellCheck={false} errors={state.errors?.schedule} hint="minute hour day month weekday, e.g. 30 */6 * * *" />
          )}
        </div>

        <label className="flex gap-2.5">
          <input type="checkbox" name="enabled" defaultChecked={checked("enabled")} className={clsx(checkboxClass, "mt-0.5")} />
          <span>
            <span className="text-sm font-medium text-fg">Enabled</span>
            <span className="block text-xs text-fg-muted">Disabled crawlers are skipped by the schedule; “Run now” still works.</span>
          </span>
        </label>

        <div className="flex flex-wrap gap-3">
          <Submit pending={pending} disabled={check.problems.length > 0}>{isNew ? "Create crawler" : "Save crawler"}</Submit>
          {isNew && (
            <Submit pending={pending} disabled={check.problems.length > 0} variant="secondary" name="intent" value="run">
              Create and run now
            </Submit>
          )}
          {check.problems.length > 0 && <span className="self-center text-xs text-danger">Fix the lines marked above first.</span>}
        </div>
      </fieldset>
    </form>
  );
}
