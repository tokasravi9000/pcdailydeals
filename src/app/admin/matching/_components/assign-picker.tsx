"use client";

import { Loader2, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { buttonClass } from "@/components/ui/button";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toast } from "@/components/ui/toaster";
import { searchProductsAction } from "../../products/actions";

type Found = Awaited<ReturnType<typeof searchProductsAction>>[number];

/** Product search popover. `onPick` gets the chosen product; used for "Assign to…" and the merge tool. */
export function ProductPicker({
  label,
  placeholder = "Search products by name, EAN or MPN…",
  excludeId,
  initialQuery = "",
  onPick,
  variant = "secondary",
}: {
  label: React.ReactNode;
  placeholder?: string;
  excludeId?: string;
  initialQuery?: string;
  onPick: (p: Found) => void | Promise<void>;
  variant?: "secondary" | "ghost" | "primary";
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<Found[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || query.trim().length < 2) return;
    let stale = false;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const r = await searchProductsAction(query, excludeId);
        if (!stale) setResults(r);
      } finally {
        if (!stale) setLoading(false);
      }
    }, 250);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [query, excludeId, open]);

  const shown = query.trim().length < 2 ? [] : results;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className={buttonClass(variant, "sm")}>{label}</button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(34rem,calc(100vw-2rem))] p-0">
        <Command shouldFilter={false}>
          <CommandInput placeholder={placeholder} value={query} onValueChange={setQuery} />
          <CommandList>
            {loading && (
              <div className="flex items-center gap-2 px-3 py-2 text-xs text-fg-muted">
                <Loader2 className="size-3.5 animate-spin" aria-hidden /> Searching…
              </div>
            )}
            <CommandEmpty>{query.trim().length < 2 ? "Type at least 2 letters." : loading ? " " : "No products found."}</CommandEmpty>
            {shown.map((r) => (
              <CommandItem
                key={r.id}
                value={r.id}
                onSelect={() => {
                  setOpen(false);
                  void onPick(r);
                }}
              >
                <span className="min-w-0 flex-1 truncate">{r.name}</span>
                <span className="shrink-0 text-xs text-fg-muted">{r.category}{r.status !== "PUBLISHED" ? ` · ${r.status.toLowerCase()}` : ""}</span>
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** "Assign to another product…" in the queue. */
export function AssignPicker({ offerTitle, assign }: { offerTitle: string; assign: (productId: string) => Promise<{ ok: boolean; message?: string }> }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  // Start the search with the model number of the offer title ("RTX 5070" → "5070").
  const words = offerTitle.split(/\s+/);
  const seed = words.find((w) => /\d{3,}/.test(w) && w.length <= 12) ?? words[0] ?? "";
  return (
    <span className="inline-flex items-center gap-2">
      <ProductPicker
        label={<><Search className="size-4" aria-hidden /> Assign to a product…</>}
        initialQuery={seed}
        onPick={(p) =>
          start(async () => {
            const r = await assign(p.id);
            if (r.message) (r.ok ? toast.success : toast.error)(r.message);
            router.refresh();
          })
        }
      />
      {pending && <Loader2 className="size-4 animate-spin text-fg-muted" aria-label="Saving" />}
    </span>
  );
}
