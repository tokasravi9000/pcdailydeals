"use client";

import clsx from "clsx";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { Field, FormResult, keepValuesOnSubmit, TextArea } from "@/components/ui/form";
import { checkboxClass } from "@/components/ui/styles";
import { toast } from "@/components/ui/toaster";
import type { FormState } from "@/lib/auth/validators";
import { cleanDomainInput, TERMS_ERROR, termsRequired } from "@/lib/crawler/schemas";
import { saveDomainAction } from "./actions";
import { Submit } from "./submit";

export type DomainValues = { domain: string; crawlAllowed: boolean; delaySec: number; maxPages: number; notes: string };

/** On/off switch that posts like a checkbox ("on" when on). */
export function Switch({ name, label, hint, checked, onChange }: { name: string; label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <button
        type="button"
        role="switch"
        id={id}
        aria-checked={checked}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onClick={() => onChange(!checked)}
        className={clsx(
          "relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40",
          checked ? "bg-brand" : "bg-line",
        )}
      >
        <span className={clsx("inline-block size-5 rounded-full bg-white shadow transition-transform", checked ? "translate-x-[22px]" : "translate-x-0.5")} />
      </button>
      {checked && <input type="hidden" name={name} value="on" />}
      <div>
        <label htmlFor={id} className="text-sm font-medium text-fg">{label}</label>
        {hint && <p id={`${id}-hint`} className="text-xs text-fg-muted">{hint}</p>}
      </div>
    </div>
  );
}

/** Add a domain (no `initial`) or edit one. `onSaved` lets a dialog close itself. */
export function DomainForm({ initial, onSaved }: { initial?: DomainValues; onSaved?: () => void }) {
  const [state, action, pending] = useActionState(saveDomainAction, {} as FormState);
  const editing = Boolean(initial);
  const v = (k: keyof DomainValues, d: string) => state.values?.[k] ?? (initial ? String(initial[k]) : d);
  const [allowed, setAllowed] = useState(initial?.crawlAllowed ?? true);
  const [terms, setTerms] = useState(editing && Boolean(initial?.crawlAllowed));
  const [domainText, setDomainText] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const needTerms = termsRequired(editing, allowed);

  // Success: toast with the next step (new domain) or close the dialog (edit), and clear the add form.
  const router = useRouter();
  const handled = useRef<FormState | null>(null);
  useEffect(() => {
    if (!state.ok || handled.current === state) return;
    handled.current = state;
    if (editing) {
      toast.success(state.message);
      onSaved?.();
      return;
    }
    toast.success(state.message, { action: { label: "Next: add product pages →", onClick: () => router.push("/admin/shop-pages") }, duration: 10_000 });
    formRef.current?.reset();
  }, [state, editing, onSaved, router]);

  const cleaned = domainText ? cleanDomainInput(domainText) : null;

  return (
    <form
      ref={formRef}
      onSubmit={keepValuesOnSubmit(action)}
      onReset={() => {
        setDomainText("");
        setTerms(false);
        setAllowed(true);
      }}
      className="space-y-5"
    >
      {!state.ok && <FormResult state={state} />}
      {editing && <input type="hidden" name="original" value={initial!.domain} />}
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
        <Field
          label="Domain"
          name="domain"
          required={!editing}
          disabled={editing}
          defaultValue={v("domain", "")}
          onChange={(e) => setDomainText(e.target.value)}
          placeholder="shopname.in"
          autoComplete="off"
          spellCheck={false}
          errors={state.errors?.domain}
          hint={
            editing ? undefined : cleaned && cleaned !== domainText.trim().toLowerCase() ? (
              <>Will be saved as <code className="font-mono text-fg">{cleaned}</code>.</>
            ) : domainText && !cleaned ? (
              <span className="text-danger">Not a host name yet, e.g. shopname.in</span>
            ) : (
              <>Exactly as in the product page addresses, e.g. shopname.in. https://, paths and queries are removed. <strong className="font-medium">www.shop.in and shop.in are different domains.</strong></>
            )
          }
        />
        <Field label="Seconds between requests" name="delaySec" type="number" min={10} max={3600} required defaultValue={v("delaySec", "10")} errors={state.errors?.delaySec} hint="At least 10. A longer robots.txt Crawl-delay wins." />
        <Field label="Pages per run" name="maxPages" type="number" min={1} max={2000} required defaultValue={v("maxPages", "500")} errors={state.errors?.maxPages} />
      </div>
      <TextArea label="Notes" name="notes" rows={2} maxLength={1000} defaultValue={v("notes", "")} hint="E.g. where the shop allows crawling." errors={state.errors?.notes} />
      <Switch
        name="crawlAllowed"
        label="Allow crawling this domain"
        checked={allowed}
        onChange={setAllowed}
        hint={allowed ? "Crawlers may visit its product pages (robots.txt is obeyed in any case)." : "Kept in the list, but nothing on it is fetched."}
      />
      <div>
        <div className="flex gap-2.5">
          <input
            type="checkbox"
            id={`terms-${editing ? initial!.domain : "new"}`}
            name="termsChecked"
            checked={terms}
            onChange={(e) => setTerms(e.target.checked)}
            className={clsx(checkboxClass, "mt-0.5")}
            aria-invalid={state.errors?.termsChecked ? true : undefined}
          />
          <label htmlFor={`terms-${editing ? initial!.domain : "new"}`} className="text-sm font-medium text-fg">
            I checked the shop&apos;s terms of use and they allow crawling.{needTerms && <span className="text-danger"> *</span>}
          </label>
        </div>
        <p className="ml-6.5 mt-0.5 text-xs text-fg-muted">Prefer the shop&apos;s affiliate feed or API when it has one.</p>
        {state.errors?.termsChecked?.map((e) => <p key={e} className="ml-6.5 mt-1 text-xs font-medium text-danger">{e}</p>)}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Submit pending={pending} disabled={needTerms && !terms}>
          {editing ? "Save domain" : "Add domain"}
        </Submit>
        {needTerms && !terms && <span className="text-xs text-fg-muted">{TERMS_ERROR}</span>}
      </div>
    </form>
  );
}
