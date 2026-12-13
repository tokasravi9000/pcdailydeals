"use client";

import { useActionState } from "react";
import { Checkbox, Field, FormResult, Select, SubmitButton, TextArea } from "@/components/ui/form";
import type { FormState } from "@/lib/auth/validators";
import { saveShopAction } from "./actions";
import { AFFILIATE_NETWORKS, type ShopValues } from "./fields";

function Group({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <fieldset className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <legend className="px-1 text-base font-semibold">{title}</legend>
      {description && <p className="-mt-1 mb-4 text-sm text-fg-muted">{description}</p>}
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

export function ShopForm({ initialValues }: { initialValues: ShopValues }) {
  const [state, action] = useActionState(saveShopAction, {} as FormState);
  const v = (k: Exclude<keyof ShopValues, "active">) => state.values?.[k] ?? initialValues[k] ?? "";
  const active = state.values ? state.values.active === "on" : initialValues.active;
  const e = (k: string) => state.errors?.[k];
  return (
    <form action={action} className="space-y-6">
      <FormResult state={state} />
      {initialValues.id && <input type="hidden" name="id" value={initialValues.id} />}

      <Group title="Shop">
        <Field label="Name" name="name" required maxLength={80} defaultValue={v("name")} errors={e("name")} />
        <Field label="Slug" name="slug" maxLength={60} spellCheck={false} defaultValue={v("slug")} errors={e("slug")} hint="Leave empty to make it from the name. Used in /shop/<slug>." />
        <Field label="Website" name="websiteUrl" type="url" required defaultValue={v("websiteUrl")} errors={e("websiteUrl")} placeholder="https://" />
        <Field label="Logo URL" name="logoUrl" defaultValue={v("logoUrl")} errors={e("logoUrl")} hint="https://… or /shops/name.svg in the public folder." />
        <Select
          label="Type"
          name="kind"
          defaultValue={v("kind")}
          errors={e("kind")}
          options={[{ value: "RETAILER", label: "Retailer (sells its own stock)" }, { value: "MARKETPLACE", label: "Marketplace (third-party sellers)" }]}
        />
        <Select
          label="Digital products"
          name="digitalSellerType"
          defaultValue={v("digitalSellerType")}
          errors={e("digitalSellerType")}
          hint="Trust label shown on keys, licences and subscriptions."
          options={[
            { value: "", label: "Doesn't sell digital products" },
            { value: "OFFICIAL", label: "Official store (publisher)" },
            { value: "AUTHORIZED", label: "Authorised reseller" },
            { value: "MARKETPLACE", label: "Key marketplace (risk notice)" },
          ]}
        />
        <Field label="City" name="city" maxLength={60} defaultValue={v("city")} errors={e("city")} hint="For local shops, e.g. Bengaluru." />
        <Field label="GSTIN" name="gstin" maxLength={15} spellCheck={false} defaultValue={v("gstin")} errors={e("gstin")} hint="Optional. Shown on the shop page." />
        <TextArea label="Description" name="description" rows={3} maxLength={1000} defaultValue={v("description")} errors={e("description")} className="sm:col-span-2" />
      </Group>

      <Group title="Shipping" description="Used when a feed or offer has no shipping cost of its own.">
        <Field label="Default shipping (₹)" name="defaultShipping" inputMode="decimal" defaultValue={v("defaultShipping")} errors={e("defaultShipping")} hint="Empty = unknown (counted as free)." />
        <Field label="Free shipping from (₹)" name="freeShippingFrom" inputMode="decimal" defaultValue={v("freeShippingFrom")} errors={e("freeShippingFrom")} />
        <Field label="Delivery time (days)" name="defaultDeliveryDays" inputMode="numeric" defaultValue={v("defaultDeliveryDays")} errors={e("defaultDeliveryDays")} />
      </Group>

      <Group title="Rating">
        <Field label="Rating (0–5)" name="rating" inputMode="decimal" defaultValue={v("rating")} errors={e("rating")} />
        <Field label="Number of reviews" name="ratingCount" inputMode="numeric" defaultValue={v("ratingCount")} errors={e("ratingCount")} />
        <Field label="Rating source" name="ratingSource" maxLength={80} defaultValue={v("ratingSource")} errors={e("ratingSource")} hint="Shown next to the score, e.g. Google reviews." className="sm:col-span-2" />
      </Group>

      <Group title="Affiliate" description="How outgoing clicks are tracked. Offers with their own affiliate URL use that instead.">
        <Select label="Network" name="affiliateNetwork" defaultValue={v("affiliateNetwork")} errors={e("affiliateNetwork")} options={AFFILIATE_NETWORKS.map((n) => ({ value: n.value, label: n.label }))} />
        <div />
        <Field
          label="Deep-link template"
          name="affiliateTemplate"
          defaultValue={v("affiliateTemplate")}
          errors={e("affiliateTemplate")}
          placeholder="https://linksredirect.com/?cid=123&url={url}  or  {url}?tag=yourtag-21"
          hint="Networks (Cuelinks, EarnKaro): their link with {url} where the product link goes. Amazon: {url}?tag=yourtag-21. Flipkart: {url}?affid=yourid. Empty = plain product links."
          className="sm:col-span-2"
        />
        <Field label="Commission (%)" name="commissionRate" inputMode="decimal" defaultValue={v("commissionRate")} errors={e("commissionRate")} hint="For revenue estimates." />
        <Field label="Conversion rate (%)" name="conversionRate" inputMode="decimal" defaultValue={v("conversionRate")} errors={e("conversionRate")} hint="Assumed share of clicks that buy." />
      </Group>

      <Checkbox label="Active" name="active" defaultChecked={active} hint="Inactive shops and their offers are hidden on the site; feeds keep running." />
      <SubmitButton className="sm:w-auto" pendingText="Saving…">
        {initialValues.id ? "Save shop" : "Add shop"}
      </SubmitButton>
    </form>
  );
}
