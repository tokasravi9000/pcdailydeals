"use client";

import clsx from "clsx";
import { Popover as P } from "radix-ui";

export const Popover = P.Root;
export const PopoverTrigger = P.Trigger;
export const PopoverAnchor = P.Anchor;

export function PopoverContent({ className, align = "start", sideOffset = 6, ...p }: React.ComponentProps<typeof P.Content>) {
  return (
    <P.Portal>
      <P.Content
        align={align}
        sideOffset={sideOffset}
        className={clsx("z-50 rounded-xl border border-line bg-surface p-1 shadow-lg focus:outline-none", className)}
        {...p}
      />
    </P.Portal>
  );
}
