"use client";

import { Loader2 } from "lucide-react";
import { buttonClass } from "@/components/ui/button";

/** Submit button with its own disabled state (e.g. until the terms box is ticked) and an optional intent. */
export function Submit({
  pending,
  disabled,
  variant = "primary",
  name,
  value,
  children,
}: {
  pending?: boolean;
  disabled?: boolean;
  variant?: "primary" | "secondary";
  name?: string;
  value?: string;
  children: React.ReactNode;
}) {
  return (
    <button type="submit" name={name} value={value} disabled={pending || disabled} aria-busy={pending || undefined} className={buttonClass(variant, "md")}>
      {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
