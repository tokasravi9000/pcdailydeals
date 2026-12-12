"use client";

import { useActionState, useState } from "react";
import { Field, FormResult, SubmitButton, TextArea } from "@/components/ui/form";
import type { FormState } from "@/lib/auth/validators";
import { saveOverrideAction, saveVisibilityAction } from "./actions";

export function VisibilityForm({ offerId, hidden, reason }: { offerId: string; hidden: boolean; reason: string }) {
  const [state, action] = useActionState(saveVisibilityAction.bind(null, offerId), {} as FormState);
  const [hide, setHide] = useState(hidden);
  return (
    <form action={action} className="space-y-4">
      <FormResult state={state} />
      <fieldset>
        <legend className="mb-2 text-sm font-medium">On the site</legend>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="inline-flex items-center gap-2">
            <input type="radio" name="hidden" value="0" checked={!hide} onChange={() => setHide(false)} className="accent-[var(--brand)]" /> Shown
          </label>
          <label className="inline-flex items-center gap-2">
            <input type="radio" name="hidden" value="1" checked={hide} onChange={() => setHide(true)} className="accent-[var(--brand)]" /> Hidden
          </label>
        </div>
      </fieldset>
      {hide && (
        <TextArea
          label="Reason"
          name="hiddenReason"
          rows={2}
          maxLength={200}
          required
          defaultValue={state.values?.hiddenReason ?? reason}
          errors={state.errors?.hiddenReason}
          hint="Only admins see this. E.g. “price in feed is wrong”, “seller has bad reviews”."
        />
      )}
      <SubmitButton className="sm:w-auto" pendingText="Saving…">Save</SubmitButton>
    </form>
  );
}

export function OverrideForm({ offerId, price, until }: { offerId: string; price: string; until: string }) {
  const [state, action] = useActionState(saveOverrideAction.bind(null, offerId), {} as FormState);
  const v = (k: string, d: string) => state.values?.[k] ?? d;
  return (
    <form action={action} className="space-y-4">
      <FormResult state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Price (₹)" name="overridePrice" inputMode="decimal" required defaultValue={v("overridePrice", price)} errors={state.errors?.overridePrice} hint="Incl. GST. Shipping still comes from the feed or the shop default." />
        <Field label="Valid until (optional)" name="overrideUntil" type="date" defaultValue={v("overrideUntil", until)} errors={state.errors?.overrideUntil} hint="End of that day, India time. Empty: until you clear it." />
      </div>
      <Field label="Note" name="note" required maxLength={200} defaultValue={v("note", "")} errors={state.errors?.note} hint="Why — saved in the audit log." />
      <SubmitButton className="sm:w-auto" pendingText="Saving…">Set price</SubmitButton>
    </form>
  );
}
