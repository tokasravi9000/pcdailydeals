"use client";

import { useActionState } from "react";
import { Field, FormResult, SubmitButton, TextArea } from "@/components/ui/form";
import type { FormState } from "@/lib/auth/validators";
import { saveBrandAction } from "./actions";

export type BrandValues = { id?: string; name: string; slug: string; logoUrl: string; aliases: string };

export function BrandForm({ initialValues }: { initialValues: BrandValues }) {
  const [state, action] = useActionState(saveBrandAction, {} as FormState);
  const v = (k: keyof BrandValues) => state.values?.[k] ?? initialValues[k] ?? "";
  return (
    <form action={action} className="space-y-4">
      <FormResult state={state} />
      {initialValues.id && <input type="hidden" name="id" value={initialValues.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" name="name" required maxLength={60} defaultValue={v("name")} errors={state.errors?.name} hint="As the brand writes it, e.g. ASUS." />
        <Field label="Slug" name="slug" maxLength={60} spellCheck={false} defaultValue={v("slug")} errors={state.errors?.slug} hint="Leave empty to make it from the name." />
      </div>
      <TextArea
        label="Aliases"
        name="aliases"
        rows={3}
        defaultValue={v("aliases")}
        errors={state.errors?.aliases}
        hint="Other spellings used by shops and feeds, one per line or comma-separated (e.g. ASUSTeK, Asus Computer). Feed brands are matched case- and punctuation-insensitive."
      />
      <Field label="Logo URL" name="logoUrl" maxLength={500} defaultValue={v("logoUrl")} errors={state.errors?.logoUrl} hint="Optional. https://… or /path in the public folder. Use logos you have the right to show." />
      <SubmitButton className="sm:w-auto" pendingText="Saving…">
        {initialValues.id ? "Save brand" : "Add brand"}
      </SubmitButton>
    </form>
  );
}
