"use client";

import clsx from "clsx";
import { createContext, useContext } from "react";

/** Label + control + hint + error, for React Hook Form fields. */
export function FieldShell({
  id,
  label,
  error,
  hint,
  aside,
  required,
  className,
  children,
}: {
  id: string;
  label: React.ReactNode;
  error?: string;
  hint?: React.ReactNode;
  aside?: React.ReactNode;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-fg">
          {label}
          {required && <span className="ml-0.5 text-danger" aria-hidden>*</span>}
        </label>
        {aside}
      </div>
      {children}
      {hint && !error && <p id={`${id}-hint`} className="mt-1.5 text-xs text-fg-muted">{hint}</p>}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** "42 / 160" with a warning colour near the limit. */
export function Counter({ value, max, soft }: { value: string; max: number; soft?: number }) {
  const n = value.length;
  return (
    <span className={clsx("text-xs tabular-nums", n > max ? "font-semibold text-danger" : soft && n > soft ? "text-warn" : "text-fg-muted")}>
      {n} / {max}
    </span>
  );
}

export function aria(id: string, error?: string, hint?: boolean) {
  return {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : hint ? `${id}-hint` : undefined,
  } as const;
}

export function Section({ title, description, children, className }: { title: string; description?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={clsx("rounded-2xl border border-line bg-surface p-5 sm:p-6", className)}>
      <h2 className="text-base font-semibold">{title}</h2>
      {description && <p className="mt-1 text-sm text-fg-muted">{description}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

/**
 * Field IDs unique to one form instance. Next.js keeps recently visited pages in the DOM
 * (hidden), so a fixed id like "p-name" could exist twice and a label would focus the wrong input.
 */
const FormIdContext = createContext("pf");
export const FormIdProvider = FormIdContext.Provider;
export function useFieldId() {
  const prefix = useContext(FormIdContext);
  return (name: string) => `${prefix}-${name}`;
}
