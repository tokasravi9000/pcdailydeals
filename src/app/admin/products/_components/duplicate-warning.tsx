"use client";

import { AlertTriangle, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import type { ProductInput } from "@/lib/products/schema";
import { checkDuplicatesAction } from "../actions";

type Hit = Awaited<ReturnType<typeof checkDuplicatesAction>>[number];

/** Looks for existing products with the same EAN / MPN or a very similar name while you type. */
export function DuplicateWarning() {
  const { control, getValues } = useFormContext<ProductInput>();
  const [name, ean, mpn, brandId] = useWatch({ control, name: ["name", "ean", "mpn", "brandId"] });
  const [hits, setHits] = useState<Hit[]>([]);

  useEffect(() => {
    if (name.trim().length < 4 && !ean.trim() && !mpn.trim()) return;
    let stale = false;
    const t = setTimeout(async () => {
      try {
        const r = await checkDuplicatesAction({ id: getValues("id"), name, ean, mpn, brandId });
        if (!stale) setHits(r);
      } catch {
        /* offline or signed out: the server checks again on save */
      }
    }, 700);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [name, ean, mpn, brandId, getValues]);

  const short = name.trim().length < 4 && !ean.trim() && !mpn.trim();
  if (short || hits.length === 0) return null;
  const hard = hits.some((h) => h.reason.startsWith("Same"));
  return (
    <div role="status" className={`rounded-xl border px-4 py-3 text-sm ${hard ? "border-danger/30 bg-danger-soft" : "border-warn/30 bg-warn-soft"}`}>
      <p className={`flex items-center gap-2 font-semibold ${hard ? "text-danger" : "text-warn"}`}>
        <AlertTriangle className="size-4" aria-hidden />
        {hard ? "This product may already exist" : "Similar products exist"}
      </p>
      <ul className="mt-2 space-y-1">
        {hits.map((h) => (
          <li key={h.id} className="flex flex-wrap items-center gap-x-2 text-fg">
            <Link href={h.editUrl} target="_blank" className="font-medium underline-offset-2 hover:underline">
              {h.name}
            </Link>
            <span className="text-xs text-fg-muted">
              {h.reason} · {h.status.toLowerCase()}
            </span>
            {h.status === "PUBLISHED" && (
              <a href={h.path} target="_blank" rel="noopener" className="text-fg-muted hover:text-fg" aria-label={`View ${h.name} on the site`}>
                <ExternalLink className="size-3.5" aria-hidden />
              </a>
            )}
          </li>
        ))}
      </ul>
      {hard && <p className="mt-2 text-xs text-fg-muted">The same EAN or MPN can&apos;t be saved twice: add your offer to the existing product instead.</p>}
    </div>
  );
}
