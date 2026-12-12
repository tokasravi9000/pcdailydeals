"use client";

import { useActionState, useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { BellRing, Heart } from "lucide-react";
import clsx from "clsx";
import { createAlertAction, type AlertFormState } from "@/app/(site)/alerts/actions";
import { toggleSaveAction } from "@/app/(site)/account/saved/actions";
import { Alert } from "@/components/ui/alert";
import { buttonClass } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, SubmitButton } from "@/components/ui/form";
import { formatINR } from "@/lib/money";

/** Heart button. Guests are sent to the login page and come back here. */
export function SaveButton({ productId, saved, signedIn, returnTo }: { productId: string; saved: boolean; signedIn: boolean; returnTo: string }) {
  const [optimistic, setOptimistic] = useOptimistic(saved);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (!signedIn) {
    return (
      <Link href={`/login?callbackUrl=${encodeURIComponent(returnTo)}`} className={buttonClass("secondary", "sm")} title="Log in to save products">
        <Heart className="size-4" aria-hidden /> Save
      </Link>
    );
  }
  return (
    <>
      <button
        type="button"
        aria-pressed={optimistic}
        disabled={pending}
        onClick={() =>
          start(async () => {
            setOptimistic(!optimistic);
            const r = await toggleSaveAction(productId);
            setError(r.ok ? null : (r.message ?? "Something went wrong."));
          })
        }
        className={buttonClass("secondary", "sm", optimistic ? "border-danger/30 text-danger" : undefined)}
      >
        <Heart className={clsx("size-4", optimistic && "fill-current")} aria-hidden />
        {optimistic ? "Saved" : "Save"}
      </button>
      {error && (
        <p role="alert" className="w-full text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </>
  );
}

const roundDown = (paise: number) => Math.max(100, Math.floor(paise / 10_000) * 10_000); // to ₹100

/** "Price alert" button with a dialog: target price (+ e-mail for guests). */
export function AlertButton({
  productId,
  productName,
  current,
  lowestEver,
  inStock,
  signedInEmail,
  existing,
}: {
  productId: string;
  productName: string;
  current: number | null;
  lowestEver: number | null;
  inStock: boolean;
  signedInEmail: string | null;
  existing: { target: number; pending: boolean } | null;
}) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState<AlertFormState, FormData>(createAlertAction.bind(null, productId), {});
  const suggested = existing?.target ?? (current !== null ? roundDown(current * 0.95) : null);
  const [target, setTarget] = useState(suggested !== null ? String(suggested / 100) : "");

  const chips =
    current !== null
      ? [
          { label: "−5%", value: roundDown(current * 0.95) },
          { label: "−10%", value: roundDown(current * 0.9) },
          { label: "−15%", value: roundDown(current * 0.85) },
          ...(lowestEver !== null && lowestEver < current ? [{ label: "Lowest ever", value: lowestEver }] : []),
        ]
      : [];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className={buttonClass(existing ? "primary" : "secondary", "sm")}>
        <BellRing className="size-4" aria-hidden />
        {existing ? `Alert at ${formatINR(existing.target)}` : "Price alert"}
      </DialogTrigger>
      <DialogContent
        title="Tell me when the price drops"
        description={
          current !== null
            ? `${productName} costs ${formatINR(current)} now${inStock ? "" : " (out of stock)"}. We'll send one e-mail when the lowest in-stock price reaches your target.`
            : `${productName} has no price yet. We'll send one e-mail when it's in stock at your price.`
        }
      >
        {state.ok ? (
          <div className="space-y-4">
            <Alert tone="success">{state.message}</Alert>
            <button type="button" onClick={() => setOpen(false)} className={buttonClass("secondary", "md", "w-full")}>
              Close
            </button>
          </div>
        ) : (
          <form action={action} className="space-y-4">
            {state.message && <Alert tone="error">{state.message}</Alert>}
            <Field
              label="Your price (₹, incl. shipping)"
              name="target"
              inputMode="decimal"
              required
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              errors={state.errors?.target}
              autoComplete="off"
            />
            {chips.length > 0 && (
              <div className="-mt-1 flex flex-wrap gap-1.5" aria-label="Quick picks">
                {chips.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    onClick={() => setTarget(String(c.value / 100))}
                    className={clsx(
                      "rounded-full border px-2.5 py-1 text-xs font-semibold",
                      target === String(c.value / 100) ? "border-brand bg-brand-soft text-brand" : "border-line hover:bg-muted",
                    )}
                  >
                    {c.label} · {formatINR(c.value)}
                  </button>
                ))}
              </div>
            )}
            {signedInEmail ? (
              <p className="text-sm text-fg-muted">
                We&apos;ll e-mail <strong className="text-fg">{signedInEmail}</strong>. Manage alerts in{" "}
                <Link href="/account/alerts" className="font-semibold text-brand hover:underline">
                  your account
                </Link>
                .
              </p>
            ) : (
              <Field
                label="Your e-mail"
                name="email"
                type="email"
                autoComplete="email"
                required
                errors={state.errors?.email}
                hint="We'll send a confirmation link first. Only alert e-mails, no newsletter. Unsubscribe with one click."
              />
            )}
            {/* Honeypot for bots: hidden from people and screen readers. */}
            <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
              <label>
                Website <input type="text" name="website" tabIndex={-1} autoComplete="off" />
              </label>
            </div>
            <SubmitButton pendingText="Saving…">{existing ? "Change alert" : "Set alert"}</SubmitButton>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
