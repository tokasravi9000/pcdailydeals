"use client";

import { useActionState, useState, useTransition } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { deleteAlertAction, updateAlertAction, type AlertFormState } from "@/app/(site)/alerts/actions";
import { toggleSaveAction } from "@/app/(site)/account/saved/actions";
import { buttonClass } from "@/components/ui/button";
import { inputClass } from "@/components/ui/form";

/** Inline "₹ [target] [Save]" for one alert. */
export function TargetForm({ alertId, target, label }: { alertId: string; target: number; label: string }) {
  const [state, action, pending] = useActionState<AlertFormState, FormData>(updateAlertAction.bind(null, alertId), {});
  const error = state.errors?.target?.[0] ?? (!state.ok ? state.message : undefined);
  return (
    <form action={action} className="flex flex-wrap items-start gap-2">
      <label className="sr-only" htmlFor={`t-${alertId}`}>
        Target price in rupees
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-fg-muted">₹</span>
        <input
          id={`t-${alertId}`}
          name="target"
          inputMode="decimal"
          defaultValue={String(target / 100)}
          className={`${inputClass} !h-9 w-32 pl-7`}
          aria-invalid={error ? true : undefined}
        />
      </div>
      <button type="submit" disabled={pending} className={buttonClass("secondary", "sm")}>
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {label}
      </button>
      {error && <p role="alert" className="w-full text-xs font-medium text-danger">{error}</p>}
      {state.ok && <p role="status" className="w-full text-xs font-medium text-best">{state.message}</p>}
    </form>
  );
}

export function RemoveAlertButton({ alertId }: { alertId: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(async () => void (await deleteAlertAction(alertId)))}
      className={buttonClass("ghost", "sm")}
      aria-label="Remove alert"
      title="Remove alert"
    >
      {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
    </button>
  );
}

export function UnsaveButton({ productId, name }: { productId: string; name: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await toggleSaveAction(productId);
            setError(r.ok ? null : (r.message ?? "Something went wrong."));
          })
        }
        className={buttonClass("ghost", "sm")}
        aria-label={`Remove ${name} from saved products`}
        title="Remove"
      >
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
      </button>
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </>
  );
}
