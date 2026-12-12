"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import clsx from "clsx";

/**
 * GET form for listing filters. With JavaScript it updates the URL instantly on every
 * checkbox/select change (number inputs on Enter or "Apply") and drops empty fields,
 * so URLs stay clean and shareable. Without JavaScript it still works as a plain form.
 */
export function FilterForm({
  id,
  action,
  children,
  className,
}: {
  id: string;
  action: string;
  children: React.ReactNode;
  className?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function navigate(form: HTMLFormElement) {
    const q = new URLSearchParams();
    for (const [k, v] of new FormData(form)) if (typeof v === "string" && v.trim()) q.append(k, v.trim());
    const qs = q.toString();
    startTransition(() => router.push(qs ? `${action}?${qs}` : action, { scroll: false }));
  }

  return (
    <form
      id={id}
      action={action}
      method="get"
      data-pending={pending || undefined}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        navigate(e.currentTarget);
      }}
      onChange={(e) => {
        const t = e.target as EventTarget;
        if (t instanceof HTMLInputElement && t.type === "number") return; // wait for Enter / Apply
        navigate(e.currentTarget);
      }}
    >
      {children}
    </form>
  );
}

/** Sort dropdown that lives outside the form (form="…") and submits it on change. */
export function SortSelect({
  formId,
  value,
  options,
}: {
  formId: string;
  value: string;
  options: readonly { value: string; label: string }[];
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-fg-muted">Sort by</span>
      <select
        name="sort"
        form={formId}
        defaultValue={value}
        onChange={() => (document.getElementById(formId) as HTMLFormElement | null)?.requestSubmit()}
        className="h-10 rounded-xl border border-line bg-surface px-3 text-sm font-medium focus:border-brand focus:outline-none"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Filters are a sidebar on desktop and a toggled panel on mobile. */
export function FiltersDrawer({ activeCount, children }: { activeCount: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="filters-panel"
        className="flex h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm font-semibold lg:hidden"
      >
        {open ? <X className="size-4" aria-hidden /> : <SlidersHorizontal className="size-4" aria-hidden />}
        Filters{activeCount > 0 && <span className="rounded-full bg-brand px-1.5 text-xs text-white dark:text-ink">{activeCount}</span>}
      </button>
      <div id="filters-panel" className={clsx("mt-4 lg:mt-0 lg:block", open ? "block" : "hidden")}>
        {children}
      </div>
    </>
  );
}
