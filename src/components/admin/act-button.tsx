"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "@/components/ui/toaster";

export type ActResult = { ok: boolean; message?: string; href?: string };

/**
 * Button for a server action that takes no form input (approve, ignore, undo…). Shows a spinner,
 * asks first when `confirm` is set, toasts the result and follows `href` when the action returns one.
 */
export function ActButton({
  action,
  confirm,
  className,
  title,
  children,
}: {
  action: () => Promise<ActResult | void>;
  confirm?: string;
  className?: string;
  title?: string;
  children: React.ReactNode;
}) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button
      type="button"
      title={title}
      disabled={pending}
      aria-busy={pending || undefined}
      className={className}
      onClick={() => {
        if (confirm && !window.confirm(confirm)) return;
        start(async () => {
          try {
            const r = await action();
            if (r?.message) (r.ok ? toast.success : toast.error)(r.message);
            if (r?.href) router.push(r.href);
          } catch (e) {
            // redirect() inside an action is not an error.
            if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
            toast.error("That did not work. Reload the page and try again.");
          }
        });
      }}
    >
      {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
