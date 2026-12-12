"use client";

import { useActionState } from "react";
import { FormResult, Select, SubmitButton } from "@/components/ui/form";
import type { FormState } from "@/lib/auth/validators";
import { setRoleAction } from "./actions";

export function RoleForm({ userId, role, disabled }: { userId: string; role: string; disabled?: boolean }) {
  const [state, action] = useActionState(setRoleAction.bind(null, userId), {} as FormState);
  return (
    <form action={action} className="space-y-4">
      <FormResult state={state} />
      <Select
        label="Role"
        name="role"
        defaultValue={state.values?.role ?? role}
        key={state.values?.role ?? role}
        disabled={disabled}
        errors={state.errors?.role}
        options={[
          { value: "USER", label: "User — the public site only" },
          { value: "EDITOR", label: "Editor — products, matching, offers, categories, brands" },
          { value: "ADMIN", label: "Admin — everything, incl. users, shops, feeds, reports" },
        ]}
      />
      {!disabled && <SubmitButton className="sm:w-auto" pendingText="Saving…">Save role</SubmitButton>}
    </form>
  );
}
