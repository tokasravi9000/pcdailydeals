"use client";

import { useActionState } from "react";
import { Field, FormResult, Select, SubmitButton } from "@/components/ui/form";
import type { FormState } from "@/lib/auth/validators";
import { createProductAction } from "../../actions";

type Opt = { value: string; label: string; disabled?: boolean };

export function NewProductFromOfferForm({
  offerId,
  defaults,
  categories,
  brands,
}: {
  offerId: string;
  defaults: { name: string; categoryId: string; brandId: string };
  categories: Opt[];
  brands: Opt[];
}) {
  const [state, action] = useActionState(createProductAction.bind(null, offerId), {} as FormState);
  const v = (k: keyof typeof defaults) => state.values?.[k] ?? defaults[k];
  return (
    <form action={action} className="space-y-4">
      <FormResult state={state} />
      <Field
        label="Product name"
        name="name"
        required
        maxLength={160}
        defaultValue={v("name")}
        errors={state.errors?.name}
        hint="The clean model name as the brand writes it, without shop extras like “with DLSS 4” or “Buy online”."
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Category" name="categoryId" required defaultValue={v("categoryId")} errors={state.errors?.categoryId} options={[{ value: "", label: "Choose…" }, ...categories]} />
        <Select label="Brand" name="brandId" defaultValue={v("brandId")} errors={state.errors?.brandId} options={[{ value: "", label: "No brand" }, ...brands]} hint="Missing? Add it under Brands (or later in the product form)." />
      </div>
      <SubmitButton className="sm:w-auto" pendingText="Creating…">Create draft and open it</SubmitButton>
    </form>
  );
}
