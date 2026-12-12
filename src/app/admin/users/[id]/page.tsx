import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LogOut, Trash2 } from "lucide-react";
import { ActButton } from "@/components/admin/act-button";
import { Badge, PageHeader } from "@/components/admin/page-header";
import { buttonClass } from "@/components/ui/button";
import { RelativeTime } from "@/components/ui/relative-time";
import { requireAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { deleteUserAction, signOutEverywhereAction } from "../actions";
import { RoleForm } from "../forms";
import { RoleBadge } from "../role-badge";

export const metadata: Metadata = { title: "User" };
export const instant = false;

export default async function UserPage({ params }: PageProps<"/admin/users/[id]">) {
  const me = await requireAdmin();
  const { id } = await params;
  const user = await db.user.findUnique({
    where: { id },
    select: {
      id: true, name: true, email: true, role: true, emailVerified: true, passwordHash: true, createdAt: true, lastLoginAt: true,
      accounts: { select: { provider: true } },
      _count: { select: { alerts: true, savedProducts: true, builds: true, clicks: true } },
      auditLogs: { orderBy: { createdAt: "desc" }, take: 25, select: { id: true, action: true, entity: true, entityId: true, createdAt: true } },
    },
  });
  if (!user) notFound();
  const self = user.id === me.id;

  const facts: [string, React.ReactNode][] = [
    ["Name", user.name ?? "—"],
    ["E-mail", <>{user.email} {user.emailVerified ? <Badge tone="best">confirmed</Badge> : <Badge tone="warn">not confirmed</Badge>}</>],
    ["Sign-in", [user.passwordHash && "Password", user.accounts.some((a) => a.provider === "google") && "Google"].filter(Boolean).join(" + ") || "—"],
    ["Joined", <RelativeTime key="j" iso={user.createdAt.toISOString()} />],
    ["Last login", user.lastLoginAt ? <RelativeTime key="l" iso={user.lastLoginAt.toISOString()} /> : "never"],
    ["Price alerts", user._count.alerts],
    ["Saved products", user._count.savedProducts],
    ["PC builds", user._count.builds],
    ["Shop clicks (signed in)", user._count.clicks],
  ];

  return (
    <>
      <PageHeader title={user.email} description={<RoleBadge role={user.role} />} back={{ href: "/admin/users", label: "Users & roles" }} />
      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="facts" className="rounded-2xl border border-line bg-surface p-6">
          <h2 id="facts" className="mb-4 text-lg font-semibold">Account</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            {facts.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-fg-muted">{k}</dt>
                <dd className="min-w-0 break-words font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
        <div className="grid content-start gap-6">
          <section aria-labelledby="role" className="rounded-2xl border border-line bg-surface p-6">
            <h2 id="role" className="mb-4 text-lg font-semibold">Role</h2>
            <RoleForm userId={user.id} role={user.role} disabled={self} />
            {self && <p className="mt-2 text-xs text-fg-muted">You can&apos;t change your own role.</p>}
          </section>
          <section aria-labelledby="sec" className="rounded-2xl border border-line bg-surface p-6">
            <h2 id="sec" className="mb-1 text-lg font-semibold">Security</h2>
            <p className="mb-4 text-sm text-fg-muted">Ends every session on every device, e.g. after a lost phone or a role removal.</p>
            <div className="flex flex-wrap gap-2">
              <ActButton action={signOutEverywhereAction.bind(null, user.id)} confirm={self ? "End all your sessions, including this one?" : "Log this user out everywhere?"} className={buttonClass("secondary", "md")}>
                <LogOut className="size-4" aria-hidden /> Log out everywhere
              </ActButton>
              {!self && (
                <ActButton
                  action={deleteUserAction.bind(null, user.id)}
                  confirm={`Delete ${user.email}? Their alerts, saved products and builds are deleted too. This can't be undone.`}
                  className={buttonClass("danger", "md")}
                >
                  <Trash2 className="size-4" aria-hidden /> Delete account
                </ActButton>
              )}
            </div>
          </section>
        </div>
      </div>
      {user.auditLogs.length > 0 && (
        <section aria-labelledby="log" className="mt-6 rounded-2xl border border-line bg-surface p-6">
          <h2 id="log" className="mb-4 text-lg font-semibold">Recent admin actions by this user</h2>
          <ul className="divide-y divide-line text-sm">
            {user.auditLogs.map((a) => (
              <li key={a.id} className="flex flex-wrap justify-between gap-2 py-1.5">
                <span><code className="font-mono text-xs">{a.action}</code> <span className="text-fg-muted">{a.entity} {a.entityId.slice(0, 10)}</span></span>
                <span className="text-xs text-fg-muted"><RelativeTime iso={a.createdAt.toISOString()} /></span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
