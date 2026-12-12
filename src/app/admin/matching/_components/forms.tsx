"use client";

import { useActionState } from "react";
import { Field, FormResult, SubmitButton } from "@/components/ui/form";
import type { FormState } from "@/lib/auth/validators";
import { bulkApproveAction, saveThresholdsAction } from "../actions";

/** Wraps the review list so ticked offers can be approved together. */
export function BulkApproveForm({ children }: { children: React.ReactNode }) {
  const [state, action] = useActionState(bulkApproveAction, {} as FormState);
  return (
    <form action={action}>
      <FormResult state={state} />
      {children}
    </form>
  );
}

export function BulkApproveButton() {
  return (
    <SubmitButton className="sm:w-auto" pendingText="Matching…">
      Approve best suggestion for ticked offers
    </SubmitButton>
  );
}

export function ThresholdsForm({ auto, review, canEdit }: { auto: number; review: number; canEdit: boolean }) {
  const [state, action] = useActionState(saveThresholdsAction, {} as FormState);
  const v = (k: "auto" | "review", d: number) => state.values?.[k] ?? String(Math.round(d * 100));
  return (
    <form action={action} className="space-y-4">
      <FormResult state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Auto-match from (%)"
          name="auto"
          type="number"
          min={70}
          max={100}
          step={1}
          required
          disabled={!canEdit}
          defaultValue={v("auto", auto)}
          errors={state.errors?.auto}
          hint="Title matches at or above this score are linked without review. Default 92."
        />
        <Field
          label="Review from (%)"
          name="review"
          type="number"
          min={30}
          max={95}
          step={1}
          required
          disabled={!canEdit}
          defaultValue={v("review", review)}
          errors={state.errors?.review}
          hint="Between this and the auto value: waits in “Needs review”. Lower: “No match”. Default 60."
        />
      </div>
      {canEdit ? (
        <SubmitButton className="sm:w-auto" pendingText="Saving…">Save thresholds</SubmitButton>
      ) : (
        <p className="text-xs text-fg-muted">Only admins can change the thresholds.</p>
      )}
    </form>
  );
}
