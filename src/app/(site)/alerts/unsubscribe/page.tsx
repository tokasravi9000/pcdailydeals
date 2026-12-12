import type { Metadata } from "next";
import { Suspense } from "react";
import { BellOff } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { findByUnsubscribeToken } from "@/lib/alerts/service";
import { formatINR } from "@/lib/money";
import { UnsubscribeForm } from "../forms";

export const metadata: Metadata = { title: "Stop price alert", robots: { index: false, follow: false } };

export default function UnsubscribePage({ searchParams }: PageProps<"/alerts/unsubscribe">) {
  return (
    <div className="mx-auto max-w-lg px-4 py-14 sm:px-6">
      <div className="rounded-3xl border border-line bg-surface p-6 sm:p-8">
        <span className="grid size-11 place-items-center rounded-2xl bg-muted text-fg-muted">
          <BellOff className="size-5" aria-hidden />
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight">Stop price alert</h1>
        <Suspense fallback={<div className="mt-6 h-24 animate-pulse rounded-xl bg-muted" />}>
          <Content searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/alerts/unsubscribe">, "searchParams">) {
  const raw = (await searchParams).token;
  const token = typeof raw === "string" ? raw : "";
  const alert = await findByUnsubscribeToken(token);
  if (!alert) return <Alert tone="error" className="mt-6">This link is not valid.</Alert>;
  const open = alert.status === "ACTIVE" || alert.status === "PENDING_CONFIRMATION";
  return (
    <>
      <p className="mt-2 text-fg-muted">
        Alert for <strong className="text-fg">{alert.product.name}</strong> at {formatINR(alert.targetPrice)}, sent to{" "}
        <strong className="text-fg">{alert.email}</strong>.
      </p>
      {!open && <p className="mt-2 text-sm text-fg-muted">This alert has already ended. You can still stop all other alerts below.</p>}
      <div className="mt-6">
        <UnsubscribeForm token={token} />
      </div>
    </>
  );
}
