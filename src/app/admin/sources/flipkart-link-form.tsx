"use client";

import { useActionState, useState } from "react";
import { Link2 } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { inputClass } from "@/components/ui/styles";
import type { FormState } from "@/lib/auth/validators";
import { ProductPicker } from "../matching/_components/assign-picker";

/** "Link a product to its Flipkart page": pick our product, paste the Flipkart link. */
export function FlipkartLinkForm({ action }: { action: (prev: FormState, fd: FormData) => Promise<FormState> }) {
  const [state, formAction, pending] = useActionState(action, {});
  const [product, setProduct] = useState<{ id: string; name: string } | null>(null);
  return (
    <form action={formAction} className="grid gap-3">
      <input type="hidden" name="productId" value={product?.id ?? ""} />
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-medium">Product:</span>
        {product ? <span className="text-sm font-semibold">{product.name}</span> : <span className="text-sm text-fg-muted">none chosen</span>}
        <ProductPicker label={product ? "Change" : "Choose product…"} onPick={(p) => setProduct({ id: p.id, name: p.name })} />
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="fk-link" className="sr-only">Flipkart product link</label>
        <input
          id="fk-link"
          name="link"
          key={state.ok ? "done" : "open"}
          defaultValue={state.ok ? "" : state.values?.link}
          required
          placeholder="https://www.flipkart.com/…/p/itm…?pid=PSRH3GG5UGB8CNEU"
          className={inputClass}
        />
        <button type="submit" disabled={pending || !product} className={buttonClass("primary", "md", "shrink-0")}>
          <Link2 className="size-4" aria-hidden /> {pending ? "Checking Flipkart…" : "Link"}
        </button>
      </div>
      {state.message && (
        <p role={state.ok ? "status" : "alert"} className={state.ok ? "text-sm font-medium text-best" : "text-sm font-medium text-danger"}>
          {state.message}
        </p>
      )}
    </form>
  );
}
