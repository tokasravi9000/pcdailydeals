"use client";

import clsx from "clsx";
import { Check, ChevronsUpDown, Loader2, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { selectClass } from "@/components/ui/styles";
import { toast } from "@/components/ui/toaster";
import { createBrandInlineAction } from "../actions";

type Brand = { id: string; name: string };

/** Searchable brand picker with "Add “…” as a new brand". */
export function BrandCombobox({
  id,
  value,
  onChange,
  brands,
  onBrandCreated,
  invalid,
}: {
  id: string;
  value: string;
  onChange: (id: string) => void;
  brands: Brand[];
  onBrandCreated: (b: Brand) => void;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [pending, start] = useTransition();
  const selected = brands.find((b) => b.id === value);
  const exact = brands.some((b) => b.name.toLowerCase() === query.trim().toLowerCase());

  const create = () =>
    start(async () => {
      const r = await createBrandInlineAction(query);
      if (!r.ok) return void toast.error(r.message);
      onBrandCreated({ id: r.id, name: r.name });
      onChange(r.id);
      toast.success(`Brand “${r.name}” ready.`);
      setOpen(false);
      setQuery("");
    });

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          className={clsx(selectClass, "flex items-center justify-between text-left", invalid && "!border-danger")}
        >
          <span className={clsx("truncate", !selected && "text-fg-muted/70")}>{selected?.name ?? "No brand"}</span>
          <ChevronsUpDown className="size-4 shrink-0 text-fg-muted" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-64 p-0">
        <Command>
          <CommandInput placeholder="Search or add a brand…" value={query} onValueChange={setQuery} />
          <CommandList>
            <CommandEmpty>{query.trim() ? "No such brand yet." : "No brands."}</CommandEmpty>
            <CommandGroup>
              <CommandItem value="__none" onSelect={() => { onChange(""); setOpen(false); }}>
                <Check className={clsx("size-4", value === "" ? "opacity-100" : "opacity-0")} aria-hidden />
                <span className="text-fg-muted">No brand</span>
              </CommandItem>
              {brands.map((b) => (
                <CommandItem key={b.id} value={`${b.name} ${b.id}`} onSelect={() => { onChange(b.id); setOpen(false); setQuery(""); }}>
                  <Check className={clsx("size-4", value === b.id ? "opacity-100" : "opacity-0")} aria-hidden />
                  {b.name}
                </CommandItem>
              ))}
            </CommandGroup>
            {query.trim() && !exact && (
              <CommandGroup heading="New brand">
                <CommandItem value={`__create ${query}`} onSelect={create} disabled={pending}>
                  {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Plus className="size-4" aria-hidden />}
                  Add “{query.trim()}”
                </CommandItem>
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
