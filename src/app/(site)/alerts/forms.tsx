"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Checkbox, SubmitButton } from "@/components/ui/form";
import { confirmAlertAction, unsubscribeAction, type AlertFormState } from "./actions";

export function ConfirmAlertForm({ token, productHref }: { token: string; productHref: string }) {
  const [state, action] = useActionState<AlertFormState, FormData>(confirmAlertAction.bind(null, token), {});
  if (state.ok) {
    return (
      <div className="space-y-4">
        <Alert tone="success">{state.message}</Alert>
        <Link href={productHref} className="text-sm font-semibold text-brand hover:underline">
          Back to the product
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      {state.message && <Alert tone="error">{state.message}</Alert>}
      <SubmitButton pendingText="Confirming…">Confirm price alert</SubmitButton>
    </form>
  );
}

export function UnsubscribeForm({ token }: { token: string }) {
  const [state, action] = useActionState<AlertFormState, FormData>(unsubscribeAction.bind(null, token), {});
  if (state.ok) return <Alert tone="success">{state.message}</Alert>;
  return (
    <form action={action} className="space-y-4">
      {state.message && <Alert tone="error">{state.message}</Alert>}
      <Checkbox name="all" label="Stop all my price alerts" hint="Every alert sent to this e-mail address." />
      <SubmitButton variant="danger" pendingText="Stopping…">Stop alert</SubmitButton>
    </form>
  );
}
