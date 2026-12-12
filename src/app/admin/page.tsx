import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, Boxes, FolderTree, GitMerge, History, Store, Tag, Users } from "lucide-react";
import { Notice } from "@/components/admin/page-header";
import { getDashboardStats } from "@/lib/admin/stats";
import { getCurrentUser } from "@/lib/auth/session";
import { legalSettingsMissing } from "@/lib/site";

export const metadata: Metadata = { title: "Dashboard" };

// Live counts on every request.
export const instant = false;

export default async function AdminDashboard({ searchParams }: PageProps<"/admin">) {
  const [s, sp, user] = await Promise.all([getDashboardStats(), searchParams, getCurrentUser()]);
  const isAdmin = user?.role === "ADMIN";

  const cards = [
    { label: "Waiting for review", value: s.review, note: `${s.unmatched} offers without a match`, Icon: GitMerge, href: "/admin/matching", show: true },
    { label: "Active products", value: s.products, Icon: Boxes, href: "/admin/products", show: true },
    { label: "Offers", value: s.offers, note: `${s.hiddenOffers} hidden`, Icon: Tag, href: "/admin/offers", show: true },
    { label: "Price changes (24 h)", value: s.changes24h, Icon: History, href: "/admin/offers", show: true },
    { label: "Categories", value: s.categories, Icon: FolderTree, href: "/admin/categories", show: true },
    { label: "Shop clicks (7 days)", value: s.clicks7d, note: "Bots excluded", Icon: BarChart3, href: "/admin/reports?days=7", show: isAdmin },
    { label: "Shops", value: s.shops, Icon: Store, href: "/admin/shops", show: isAdmin },
    { label: "Users", value: s.users, note: `${s.admins} admin${s.admins === 1 ? "" : "s"}`, Icon: Users, href: "/admin/users", show: isAdmin },
  ].filter((c) => c.show);

  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
      <p className="mt-1 text-sm text-fg-muted">Overview of the catalogue{isAdmin ? "" : " (editor view)"}.</p>
      {isAdmin && legalSettingsMissing().length > 0 && (
        <p className="mt-6 rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn">
          <strong>Legal pages show placeholders.</strong> Set {legalSettingsMissing().join(", ")} in .env (IT Rules 2021 require a named
          grievance officer), and have the legal pages reviewed by a lawyer before launch.
        </p>
      )}
      {sp.denied === "1" && <div className="mt-6"><Notice tone="error">That page is for admins only. Ask an admin if you need access.</Notice></div>}
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(({ label, value, note, Icon, href }) => (
          <li key={label}>
            <Link href={href} className="block h-full rounded-2xl border border-line bg-surface p-5 transition hover:border-brand/40">
              <div className="flex items-center justify-between">
                <p className="text-sm text-fg-muted">{label}</p>
                <Icon className="size-5 text-brand" aria-hidden />
              </div>
              <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums">{value.toLocaleString("en-IN")}</p>
              {note && <p className="mt-1 text-xs text-fg-muted">{note}</p>}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
