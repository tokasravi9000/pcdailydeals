"use client";

import { Toaster as Sonner } from "sonner";

export { toast } from "sonner";

/** Toast host (sonner), themed with the site's tokens. Mounted once in the admin layout. */
export function Toaster() {
  return (
    <Sonner
      position="bottom-right"
      offset={88}
      toastOptions={{
        classNames: {
          toast: "!rounded-xl !border !border-line !bg-surface !text-fg !shadow-lg",
          description: "!text-fg-muted",
          success: "[&_[data-icon]]:!text-best",
          error: "[&_[data-icon]]:!text-danger",
        },
      }}
    />
  );
}
