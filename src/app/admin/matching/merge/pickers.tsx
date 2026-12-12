"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { ProductPicker } from "../_components/assign-picker";

/** Sets ?from= / ?into= in the URL; the page shows the preview. */
export function MergePicker({ param, label, excludeId }: { param: "from" | "into"; label: string; excludeId?: string }) {
  const router = useRouter();
  const sp = useSearchParams();
  return (
    <ProductPicker
      label={label}
      excludeId={excludeId}
      onPick={(p) => {
        const next = new URLSearchParams(sp.toString());
        next.set(param, p.id);
        router.replace(`/admin/matching/merge?${next.toString()}`);
      }}
    />
  );
}
