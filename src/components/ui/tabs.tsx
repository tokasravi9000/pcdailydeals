"use client";

import clsx from "clsx";
import { Tabs as T } from "radix-ui";

export const Tabs = T.Root;

export function TabsList({ className, ...p }: React.ComponentProps<typeof T.List>) {
  return <T.List className={clsx("flex gap-1 overflow-x-auto border-b border-line", className)} {...p} />;
}

export function TabsTrigger({ className, ...p }: React.ComponentProps<typeof T.Trigger>) {
  return (
    <T.Trigger
      className={clsx(
        "relative -mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 border-transparent px-3.5 py-2.5 text-sm font-medium text-fg-muted transition-colors hover:text-fg",
        "data-[state=active]:border-brand data-[state=active]:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40",
        className,
      )}
      {...p}
    />
  );
}

export function TabsContent({ className, ...p }: React.ComponentProps<typeof T.Content>) {
  return <T.Content className={clsx("pt-6 focus-visible:outline-none", className)} {...p} />;
}
