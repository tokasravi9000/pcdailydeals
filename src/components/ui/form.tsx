"use client";

import clsx from "clsx";
import { Loader2 } from "lucide-react";
import { startTransition, useId } from "react";
import { useFormStatus } from "react-dom";
import { buttonClass } from "./button";
import { checkboxClass, inputClass, labelClass, selectClass, textareaClass } from "./styles";

export { inputClass };

type FieldProps = React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  name: string;
  errors?: string[];
  hint?: React.ReactNode;
  labelAside?: React.ReactNode;
};

/** Field ids default to `f-<name>-<unique>`; pass `id` to fix one. */
export function Field({ label, name, errors, hint, labelAside, className, id: idProp, ...input }: FieldProps) {
  // Unique per instance: Next.js keeps visited pages in the DOM (hidden), so a fixed id could repeat.
  const auto = useId();
  const id = idProp ?? `f-${name}-${auto.replace(/[^a-zA-Z0-9]/g, "")}`;
  const errorId = errors?.length ? `${id}-error` : undefined;
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-fg">
          {label}
        </label>
        {labelAside}
      </div>
      <input
        id={id}
        name={name}
        aria-invalid={errors?.length ? true : undefined}
        aria-describedby={clsx(errorId, hintId) || undefined}
        className={inputClass}
        {...input}
      />
      {hint && (
        <p id={hintId} className="mt-1.5 text-xs text-fg-muted">
          {hint}
        </p>
      )}
      {errors?.map((e) => (
        <p key={e} id={errorId} className="mt-1.5 text-xs font-medium text-danger">
          {e}
        </p>
      ))}
    </div>
  );
}

export function SubmitButton({
  children,
  pendingText,
  variant = "primary",
  className,
  pending: pendingProp,
}: {
  children: React.ReactNode;
  pendingText?: string;
  variant?: "primary" | "secondary" | "danger";
  className?: string;
  /** For forms submitted with `keepValuesOnSubmit` (useFormStatus does not see those). */
  pending?: boolean;
}) {
  const pending = useFormStatus().pending || Boolean(pendingProp);
  return (
    <button type="submit" disabled={pending} className={buttonClass(variant, "md", clsx("w-full", className))}>
      {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {pending ? (pendingText ?? children) : children}
    </button>
  );
}

/**
 * onSubmit for a useActionState form that must keep what was typed after a failed submit.
 * A plain `action={…}` form is reset by React when the action ends, and selects then jump back to
 * their first option. Use the third value of useActionState for the pending state.
 */
export function keepValuesOnSubmit(dispatch: (fd: FormData) => void) {
  return (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => dispatch(fd));
  };
}

function describedBy(id: string, errors?: string[], hint?: React.ReactNode) {
  return clsx(errors?.length && `${id}-error`, hint && `${id}-hint`) || undefined;
}

function FieldFoot({ id, errors, hint }: { id: string; errors?: string[]; hint?: React.ReactNode }) {
  return (
    <>
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-fg-muted">
          {hint}
        </p>
      )}
      {errors?.map((e) => (
        <p key={e} id={`${id}-error`} className="mt-1.5 text-xs font-medium text-danger">
          {e}
        </p>
      ))}
    </>
  );
}

type Common = { label: string; name: string; errors?: string[]; hint?: React.ReactNode; className?: string; id?: string };

export function TextArea({ label, name, errors, hint, className, id: idProp, ...rest }: Common & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  // Unique per instance: Next.js keeps visited pages in the DOM (hidden), so a fixed id could repeat.
  const auto = useId();
  const id = idProp ?? `f-${name}-${auto.replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <div className={className}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <textarea id={id} name={name} aria-invalid={errors?.length ? true : undefined} aria-describedby={describedBy(id, errors, hint)} className={textareaClass} {...rest} />
      <FieldFoot id={id} errors={errors} hint={hint} />
    </div>
  );
}

export function Select({
  label, name, errors, hint, className, id: idProp, options, ...rest
}: Common & React.SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string; disabled?: boolean }[] }) {
  // Unique per instance: Next.js keeps visited pages in the DOM (hidden), so a fixed id could repeat.
  const auto = useId();
  const id = idProp ?? `f-${name}-${auto.replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <div className={className}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <select id={id} name={name} aria-invalid={errors?.length ? true : undefined} aria-describedby={describedBy(id, errors, hint)} className={selectClass} {...rest}>
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
      <FieldFoot id={id} errors={errors} hint={hint} />
    </div>
  );
}

export function Checkbox({ label, name, hint, className, id: idProp, ...rest }: Omit<Common, "errors"> & React.InputHTMLAttributes<HTMLInputElement>) {
  // Unique per instance: Next.js keeps visited pages in the DOM (hidden), so a fixed id could repeat.
  const auto = useId();
  const id = idProp ?? `f-${name}-${auto.replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <div className={clsx("flex gap-2.5", className)}>
      <input type="checkbox" id={id} name={name} className={clsx(checkboxClass, "mt-0.5")} aria-describedby={hint ? `${id}-hint` : undefined} {...rest} />
      <div>
        <label htmlFor={id} className="text-sm font-medium text-fg">
          {label}
        </label>
        {hint && (
          <p id={`${id}-hint`} className="text-xs text-fg-muted">
            {hint}
          </p>
        )}
      </div>
    </div>
  );
}

/** Success / error banner for a useActionState form. */
export function FormResult({ state }: { state: { ok?: boolean; message?: string } }) {
  if (!state.message) return null;
  return (
    <div
      role={state.ok ? "status" : "alert"}
      className={clsx(
        "rounded-xl border px-3.5 py-3 text-sm font-medium",
        state.ok ? "border-best/30 bg-best-soft text-best" : "border-danger/30 bg-danger-soft text-danger",
      )}
    >
      {state.message}
    </div>
  );
}
