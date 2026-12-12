"use client";

import clsx from "clsx";
import { Command as C } from "cmdk";
import { Search } from "lucide-react";

export function Command({ className, ...p }: React.ComponentProps<typeof C>) {
  return <C className={clsx("flex flex-col", className)} {...p} />;
}

export function CommandInput({ className, ...p }: React.ComponentProps<typeof C.Input>) {
  return (
    <div className="flex items-center gap-2 border-b border-line px-3">
      <Search className="size-4 shrink-0 text-fg-muted" aria-hidden />
      <C.Input className={clsx("h-10 w-full bg-transparent text-sm outline-none placeholder:text-fg-muted/70", className)} {...p} />
    </div>
  );
}

export function CommandList({ className, ...p }: React.ComponentProps<typeof C.List>) {
  return <C.List className={clsx("max-h-72 overflow-y-auto p-1", className)} {...p} />;
}

export const CommandEmpty = ({ className, ...p }: React.ComponentProps<typeof C.Empty>) => (
  <C.Empty className={clsx("px-3 py-6 text-center text-sm text-fg-muted", className)} {...p} />
);

export const CommandGroup = ({ className, ...p }: React.ComponentProps<typeof C.Group>) => (
  <C.Group className={clsx("[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-fg-muted", className)} {...p} />
);

export function CommandItem({ className, ...p }: React.ComponentProps<typeof C.Item>) {
  return (
    <C.Item
      className={clsx(
        "flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm data-[selected=true]:bg-muted data-[disabled=true]:opacity-50",
        className,
      )}
      {...p}
    />
  );
}
