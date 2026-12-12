import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BellRing } from "lucide-react";
import clsx from "clsx";
import { CategoryIcon } from "@/components/brand/category-icon";
import { RelativeTime } from "@/components/ui/relative-time";
import { requireUser } from "@/lib/auth/session";
import { categoryIndex, getAllCategories } from "@/lib/catalog/categories";
import { productPath } from "@/lib/catalog/paths";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { AccountNav } from "../account-nav";
import { RemoveAlertButton, TargetForm } from "./forms";

export const metadata: Metadata = { title: "Price alerts", robots: { index: false } };
export const instant = false;

export default function AlertsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">My account</h1>
      <Suspense fallback={<div className="mt-6 h-11 border-b border-line" />}>
        <AccountNav />
      </Suspense>
      <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-3xl bg-muted" />}>
        <Alerts />
      </Suspense>
    </div>
  );
}

const STATUS = {
  ACTIVE: { label: "Watching", cls: "bg-brand-soft text-brand" },
  PENDING_CONFIRMATION: { label: "Confirm by e-mail", cls: "bg-warn-soft text-warn" },
  TRIGGERED: { label: "Sent", cls: "bg-best-soft text-best" },
  CANCELLED: { label: "Stopped", cls: "bg-muted text-fg-muted" },
} as const;

async function Alerts() {
  const sessionUser = await requireUser("/account/alerts");
  const user = await db.user.findUniqueOrThrow({ where: { id: sessionUser.id }, select: { id: true, email: true, emailVerified: true } });
  const [alerts, all] = await Promise.all([
    db.priceAlert.findMany({
      // Alerts set while logged out with the same address show up here once the e-mail is confirmed.
      where: { OR: [{ userId: user.id }, ...(user.emailVerified ? [{ email: user.email }] : [])] },
      orderBy: [{ createdAt: "desc" }],
      take: 300,
      select: {
        id: true, status: true, targetPrice: true, triggeredAt: true, triggeredPrice: true, createdAt: true,
        product: { select: { name: true, slug: true, imageUrl: true, lowestTotal: true, inStockCount: true, status: true, categoryId: true, category: { select: { slug: true } } } },
      },
    }),
    getAllCategories(),
  ]);
  const idx = categoryIndex(all);
  const order = { ACTIVE: 0, PENDING_CONFIRMATION: 1, TRIGGERED: 2, CANCELLED: 3 };
  alerts.sort((a, b) => order[a.status] - order[b.status]);
  const watching = alerts.filter((a) => a.status === "ACTIVE").length;

  if (alerts.length === 0) {
    return (
      <div className="mt-8 flex flex-col items-center rounded-3xl border border-dashed border-line bg-surface px-6 py-14 text-center">
        <BellRing className="size-10 text-fg-muted" aria-hidden />
        <h2 className="mt-3 font-semibold">No price alerts yet</h2>
        <p className="mt-1 max-w-sm text-sm text-fg-muted">
          On any product page, press <strong>Price alert</strong> and choose your price. We send one e-mail when it gets there.
        </p>
        <Link href="/deals" className="mt-4 text-sm font-semibold text-brand hover:underline">
          See today&apos;s deals
        </Link>
      </div>
    );
  }

  return (
    <section className="mt-8">
      <p className="text-sm text-fg-muted">
        {watching > 0 ? `${watching} ${watching === 1 ? "alert is" : "alerts are"} watching prices` : "No alert is watching prices right now"} for{" "}
        <strong className="text-fg">{user.email}</strong>. Each alert sends one e-mail, then stops; press <em>Watch again</em> to keep watching.
      </p>
      {!user.emailVerified && (
        <p className="mt-3 rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn">
          Confirm your e-mail address (see <Link href="/account" className="font-semibold underline">Profile</Link>) so your alerts can start.
        </p>
      )}
      <ul className="mt-4 divide-y divide-line rounded-3xl border border-line bg-surface">
        {alerts.map((a) => {
          const p = a.product;
          const live = p.status === "PUBLISHED";
          const cat = idx.byId.get(p.categoryId);
          const s = STATUS[a.status];
          const open = a.status === "ACTIVE" || a.status === "PENDING_CONFIRMATION";
          return (
            <li key={a.id} className="grid gap-3 p-4 sm:grid-cols-[3rem_1fr_auto] sm:items-start">
              <div className="hidden size-12 place-items-center overflow-hidden rounded-xl bg-muted sm:grid">
                {p.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- feed images of any origin
                  <img src={p.imageUrl} alt="" className="max-h-full object-contain" />
                ) : (
                  <CategoryIcon icon={cat?.icon} className="size-5 text-brand/50" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={clsx("rounded-full px-2 py-0.5 text-[11px] font-bold", s.cls)}>{s.label}</span>
                  {live ? (
                    <Link href={productPath(p.category.slug, p.slug)} className="font-semibold leading-snug hover:text-brand">
                      {p.name}
                    </Link>
                  ) : (
                    <span className="font-semibold text-fg-muted">{p.name} (no longer listed)</span>
                  )}
                </div>
                <p className="mt-1 text-sm text-fg-muted">
                  Now {p.lowestTotal !== null ? <strong className="text-fg">{formatINR(p.lowestTotal)}</strong> : "no price"}
                  {p.lowestTotal !== null && p.inStockCount === 0 && " (out of stock)"} · target {formatINR(a.targetPrice)}
                  {a.status === "TRIGGERED" && a.triggeredAt && (
                    <>
                      {" "}· sent <RelativeTime iso={a.triggeredAt.toISOString()} /> at {formatINR(a.triggeredPrice ?? a.targetPrice)}
                    </>
                  )}
                </p>
                {live && (
                  <div className="mt-3">
                    <TargetForm alertId={a.id} target={a.targetPrice} label={open ? "Change" : "Watch again"} />
                  </div>
                )}
              </div>
              <div className="sm:justify-self-end">
                <RemoveAlertButton alertId={a.id} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
