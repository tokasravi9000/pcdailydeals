"use client";

import { Package, X } from "lucide-react";
import { useActionState, useState } from "react";
import { Field, FormResult, keepValuesOnSubmit, Select, SubmitButton } from "@/components/ui/form";
import type { FormState } from "@/lib/auth/validators";
import { CRAWLER_SCHEDULES } from "@/lib/crawler/schemas";
import { ProductPicker } from "../matching/_components/assign-picker";
import { addShopPageAction, saveScheduleAction } from "./actions";

type Shop = { value: string; label: string; host: string; allowed: boolean };

/** Product + shop + page address. The product stays chosen after saving, for its next shop. */
export function AddShopPageForm({ shops, initialProduct }: { shops: Shop[]; initialProduct: { id: string; name: string } | null }) {
  const [state, action, pending] = useActionState(addShopPageAction, {} as FormState);
  const [product, setProduct] = useState(initialProduct);
  const [shopId, setShopId] = useState("");
  const [url, setUrl] = useState("");
  const shop = shops.find((s) => s.value === shopId);
  const [seen, setSeen] = useState(state);
  if (seen !== state) {
    // After a successful save: clear the address, keep the product and shop list as they are.
    setSeen(state);
    if (state.ok) setUrl("");
  }

  return (
    <form onSubmit={keepValuesOnSubmit(action)} className="space-y-4">
      <FormResult state={state} />
      <div>
        <span className="mb-1.5 block text-sm font-medium">Product <span className="text-danger">*</span></span>
        {product ? (
          <div className="flex items-center gap-3 rounded-xl border border-line bg-muted/50 px-3 py-2">
            <Package className="size-4 shrink-0 text-fg-muted" aria-hidden />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{product.name}</span>
            <button type="button" onClick={() => setProduct(null)} className="rounded-md p-1 text-fg-muted hover:bg-muted hover:text-fg" aria-label="Choose another product">
              <X className="size-4" aria-hidden />
            </button>
          </div>
        ) : (
          <ProductPicker label="Choose product…" onPick={(p) => setProduct({ id: p.id, name: p.name })} variant="secondary" />
        )}
        <input type="hidden" name="productId" value={product?.id ?? ""} />
        <input type="hidden" name="productName" value={product?.name ?? ""} />
        {state.errors?.productId?.map((e) => <p key={e} className="mt-1.5 text-xs font-medium text-danger">{e}</p>)}
      </div>
      <div className="grid gap-4 sm:grid-cols-[14rem_minmax(0,1fr)]">
        <Select
          label="Shop"
          name="shopId"
          value={shopId}
          onChange={(e) => setShopId(e.target.value)}
          options={[{ value: "", label: "— Choose —" }, ...shops.map((s) => ({ value: s.value, label: s.allowed ? s.label : `${s.label} (not allowed yet)` }))]}
          errors={state.errors?.shopId}
          hint={shop ? (shop.allowed ? `Pages on ${shop.host}` : `Allow ${shop.host || "its website"} in Crawler → 1. Allow domain first.`) : undefined}
        />
        <Field
          label="Page address"
          name="url"
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://www.shop.in/product-page"
          spellCheck={false}
          maxLength={2000}
          errors={state.errors?.url}
          hint="Open the product at the shop and copy the address from the browser."
        />
      </div>
      <SubmitButton className="sm:w-auto" pending={pending} pendingText="Adding…">Add shop page</SubmitButton>
    </form>
  );
}

export function ScheduleForm({ value }: { value: string }) {
  const [state, action, pending] = useActionState(saveScheduleAction, {} as FormState);
  const [schedule, setSchedule] = useState(value);
  return (
    <form onSubmit={keepValuesOnSubmit(action)} className="flex flex-wrap items-end gap-3">
      <Select
        label="Check automatically"
        name="schedule"
        value={schedule}
        onChange={(e) => setSchedule(e.target.value)}
        options={CRAWLER_SCHEDULES.map((s) => ({ value: s.value, label: s.label }))}
        errors={state.errors?.schedule}
        className="w-56"
      />
      <SubmitButton variant="secondary" className="sm:w-auto" pending={pending} pendingText="Saving…">Save</SubmitButton>
      {state.message && <p role="status" className={`w-full text-xs ${state.ok ? "text-best" : "text-danger"}`}>{state.message}</p>}
    </form>
  );
}
