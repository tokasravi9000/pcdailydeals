"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Field, SubmitButton } from "@/components/ui/form";
import type { FormState } from "@/lib/auth/validators";
import {
  changePasswordAction,
  deleteAccountAction,
  resendVerificationAction,
  updateProfileAction,
} from "./actions";

const initial: FormState = {};

function Result({ state }: { state: FormState }) {
  if (!state.message) return null;
  return <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>;
}

export function ProfileForm({ name }: { name: string }) {
  const [state, action] = useActionState(updateProfileAction, initial);
  return (
    <form action={action} className="space-y-4">
      <Result state={state} />
      <Field label="Name" name="name" autoComplete="name" required maxLength={80} defaultValue={name} errors={state.errors?.name} />
      <SubmitButton variant="secondary" className="sm:w-auto" pendingText="Saving…">
        Save name
      </SubmitButton>
    </form>
  );
}

export function PasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const [state, action] = useActionState(changePasswordAction, initial);
  return (
    <form action={action} className="space-y-4">
      <Result state={state} />
      {hasPassword && (
        <Field label="Current password" name="current" type="password" autoComplete="current-password" required errors={state.errors?.current} />
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={hasPassword ? "New password" : "Password"} name="password" type="password" autoComplete="new-password" required minLength={8} hint="At least 8 characters." errors={state.errors?.password} />
        <Field label="Repeat password" name="confirm" type="password" autoComplete="new-password" required errors={state.errors?.confirm} />
      </div>
      <SubmitButton variant="secondary" className="sm:w-auto" pendingText="Saving…">
        {hasPassword ? "Change password" : "Set password"}
      </SubmitButton>
    </form>
  );
}

export function ResendVerificationForm() {
  const [state, action] = useActionState(resendVerificationAction, initial);
  return (
    <form action={action} className="space-y-3">
      <Result state={state} />
      {!state.ok && (
        <SubmitButton variant="secondary" className="sm:w-auto" pendingText="Sending…">
          Send confirmation e-mail again
        </SubmitButton>
      )}
    </form>
  );
}

export function DeleteAccountForm({ hasPassword }: { hasPassword: boolean }) {
  const [state, action] = useActionState(deleteAccountAction, initial);
  return (
    <form action={action} className="space-y-4">
      <Result state={state} />
      <Field
        label={hasPassword ? "Enter your password to confirm" : "Type your e-mail address to confirm"}
        name="confirm"
        id="delete-confirm"
        type={hasPassword ? "password" : "email"}
        autoComplete={hasPassword ? "current-password" : "off"}
        required
        errors={state.errors?.confirm}
      />
      <SubmitButton variant="danger" className="sm:w-auto" pendingText="Deleting…">
        Delete my account permanently
      </SubmitButton>
    </form>
  );
}
