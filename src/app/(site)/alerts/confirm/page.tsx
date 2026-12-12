import type { Metadata } from "next";
import { Suspense } from "react";
import { BellRing } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { findPendingAlert } from "@/lib/alerts/service";
import { productPath } from "@/lib/catalog/paths";
import { formatINR } from "@/lib/money";
import { ConfirmAlertForm } from "../forms";

export const metadata: Metadata = { title: "Confirm price alert", robots: { index: false, follow: false } };

/**
 * The e-mail link opens this page; the alert starts only after the button is pressed, so
 * mail scanners that open links don't confirm alerts on their own.
 */
export default function ConfirmAlertPage({ searchParams }: PageProps<"/alerts/confirm">) {
  return (
    <div className="mx-auto max-w-lg px-4 py-14 sm:px-6">
      <div className="rounded-3xl border border-line bg-surface p-6 sm:p-8">
        <span className="grid size-11 place-items-center rounded-2xl bg-brand-soft text-brand">
          <BellRing className="size-5" aria-hidden />
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight">Confirm your price alert</h1>
        <Suspense fallback={<div className="mt-6 h-24 animate-pulse rounded-xl bg-muted" />}>
          <Content searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/alerts/confirm">, "searchParams">) {
  const raw = (await searchParams).token;
  const token = typeof raw === "string" ? raw : "";
  const alert = await findPendingAlert(token);
  if (!alert) {
    return (
      <Alert tone="error" className="mt-6">
        This link is not valid. It may have been replaced by a newer e-mail. Set the alert again on the product page.
      </Alert>
    );
  }
  const href = productPath(alert.product.category.slug, alert.product.slug);
  return (
    <>
      <p className="mt-2 text-fg-muted">
        We&apos;ll e-mail <strong className="text-fg">{alert.email}</strong> once when <strong className="text-fg">{alert.product.name}</strong>{" "}
        costs <strong className="text-fg">{formatINR(alert.targetPrice)}</strong> or less.
      </p>
      <div className="mt-6">
        {alert.status === "ACTIVE" ? (
          <Alert tone="success">This alert is already on.</Alert>
        ) : alert.status === "PENDING_CONFIRMATION" ? (
          <ConfirmAlertForm token={token} productHref={href} />
        ) : (
          <Alert tone="error">This alert was stopped or has already been sent.</Alert>
        )}
      </div>
    </>
  );
}
