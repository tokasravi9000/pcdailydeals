import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ExternalLink } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Toaster } from "@/components/ui/toaster";
import { getCurrentUser, requireStaff } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { AdminNav } from "./nav";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin" }, robots: { index: false } };

// Admin pages read the session on every request.
export const instant = false;

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex min-h-screen flex-1 flex-col lg:flex-row">
      <aside className="border-b border-line bg-surface lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r">
        <div className="flex h-16 items-center justify-between px-5">
          <Link href="/admin" aria-label="Admin dashboard">
            <Logo />
          </Link>
          <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-bold text-brand-strong">ADMIN</span>
        </div>
        <nav aria-label="Admin" className="px-3 pb-4">
          <Suspense fallback={<AdminNav role={null} />}>
            <NavForUser />
          </Suspense>
          <Link href="/" className="mt-4 hidden items-center gap-2 px-3 text-xs text-fg-muted hover:text-fg lg:flex">
            <ExternalLink className="size-3.5" aria-hidden /> View site
          </Link>
        </nav>
      </aside>
      <div className="min-w-0 flex-1">
        <Suspense fallback={<div className="m-8 h-64 animate-pulse rounded-3xl bg-muted" />}>
          <AdminGate>{children}</AdminGate>
        </Suspense>
      </div>
      <Toaster />
    </div>
  );
}

async function NavForUser() {
  const user = await getCurrentUser();
  const queue = await db.offer.count({ where: { matchStatus: "PENDING_REVIEW" } });
  return <AdminNav role={user?.role ?? null} queue={queue} />;
}

/** Server-side check on every admin request (the proxy check alone is not enough). */
async function AdminGate({ children }: { children: React.ReactNode }) {
  await requireStaff();
  return <div className="mx-auto max-w-7xl px-4 py-8 sm:px-8">{children}</div>;
}
