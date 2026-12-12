"use client";

import clsx from "clsx";
import { DropdownMenu as M } from "radix-ui";

export const DropdownMenu = M.Root;
export const DropdownMenuTrigger = M.Trigger;

export function DropdownMenuContent({ className, align = "end", sideOffset = 4, ...p }: React.ComponentProps<typeof M.Content>) {
  return (
    <M.Portal>
      <M.Content
        align={align}
        sideOffset={sideOffset}
        className={clsx("z-50 min-w-44 rounded-xl border border-line bg-surface p-1 shadow-lg", className)}
        {...p}
      />
    </M.Portal>
  );
}

export function DropdownMenuItem({ className, danger, ...p }: React.ComponentProps<typeof M.Item> & { danger?: boolean }) {
  return (
    <M.Item
      className={clsx(
        "flex cursor-pointer select-none items-center gap-2 rounded-lg px-2.5 py-2 text-sm outline-none data-[highlighted]:bg-muted data-[disabled]:opacity-50",
        danger && "text-danger",
        className,
      )}
      {...p}
    />
  );
}

export const DropdownMenuSeparator = () => <M.Separator className="my-1 h-px bg-line" />;
