import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { Badge, Notice, PageHeader } from "@/components/admin/page-header";
import { cleanParams, one, Pager } from "@/components/admin/pager";
import { buttonClass } from "@/components/ui/button";
import { RelativeTime } from "@/components/ui/relative-time";
import { inputClass, selectClass } from "@/components/ui/styles";
import { requireAdmin } from "@/lib/auth/session";
import { withQuery } from "@/lib/catalog/paths";
import { db } from "@/lib/db";
import { RoleBadge } from "./role-badge";

export const metadata: Metadata = { title: "Users & roles" };
export const instant = false;

const PER_PAGE = 30;
const ROLES = { "": "All roles", ADMIN: "Admins", EDITOR: "Editors", USER: "Users" } as const;
const SORTS = {
  new: { label: "Newest", orderBy: { createdAt: "desc" } },
  login: { label: "Last login", orderBy: { lastLoginAt: { sort: "desc", nulls: "last" } } },
  email: { label: "E-mail A–Z", orderBy: { email: "asc" } },
} satisfies Record<string, { label: string; orderBy: Prisma.UserOrderByWithRelationInput }>;
type SortKey = keyof typeof SORTS;

export default async function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  await requireAdmin();
  const sp = await searchParams;
  const q = one(sp.q).trim().slice(0, 100);
  const role = one(sp.role) in ROLES ? (one(sp.role) as keyof typeof ROLES) : "";
  const sort: SortKey = one(sp.sort) in SORTS ? (one(sp.sort) as SortKey) : "new";
  const page = Math.max(1, Number.parseInt(one(sp.page), 10) || 1);

  const where: Prisma.UserWhereInput = {
    role: role || undefined,
    ...(q ? { OR: [{ email: { contains: q.toLowerCase() } }, { name: { contains: q, mode: "insensitive" } }] } : {}),
  };
  const [total, users, byRole] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({
      where,
      orderBy: [SORTS[sort].orderBy, { id: "asc" }],
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      select: {
        id: true, name: true, email: true, role: true, emailVerified: true, passwordHash: true, createdAt: true, lastLoginAt: true,
        accounts: { select: { provider: true } },
        _count: { select: { alerts: true, savedProducts: true } },
      },
    }),
    db.user.groupBy({ by: ["role"], _count: true }),
  ]);
  const n = (r: string) => byRole.find((x) => x.role === r)?._count ?? 0;
  const params = { q, role, sort: sort === "new" ? "" : sort };

  return (
    <>
      <PageHeader
        title="Users & roles"
        description={`${n("USER")} users · ${n("EDITOR")} editors · ${n("ADMIN")} admins. Editors manage the catalogue (products, matching, offers, categories, brands); admins also manage users, shops, feeds and reports.`}
      />
      {sp.deleted === "1" && <Notice>Account deleted.</Notice>}
      <form role="search" className="mb-4 grid gap-2 sm:grid-cols-[minmax(0,2fr)_repeat(2,minmax(0,1fr))_auto]">
        <div>
          <label htmlFor="uq" className="sr-only">Search</label>
          <input id="uq" name="q" defaultValue={q} placeholder="E-mail or name" className={inputClass} />
        </div>
        <div>
          <label htmlFor="urole" className="sr-only">Role</label>
          <select id="urole" name="role" defaultValue={role} className={selectClass}>
            {Object.entries(ROLES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="usort" className="sr-only">Sort</label>
          <select id="usort" name="sort" defaultValue={sort} className={selectClass}>
            {Object.entries(SORTS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
          </select>
        </div>
        <button type="submit" className={buttonClass("secondary", "md")}>
          <Search className="size-4" aria-hidden /> Filter
        </button>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-fg-muted">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">User</th>
              <th scope="col" className="px-4 py-3 font-semibold">Role</th>
              <th scope="col" className="px-4 py-3 font-semibold">Sign-in</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">Alerts</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">Saved</th>
              <th scope="col" className="px-4 py-3 font-semibold">Joined</th>
              <th scope="col" className="px-4 py-3 font-semibold">Last login</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {users.length === 0 && <tr><td colSpan={7} className="px-4 py-10 text-center text-fg-muted">No users match.</td></tr>}
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-muted/50">
                <td className="max-w-xs px-4 py-2">
                  <Link href={`/admin/users/${u.id}`} className="block truncate font-medium hover:text-brand">{u.email}</Link>
                  <span className="block truncate text-xs text-fg-muted">{u.name ?? "—"}</span>
                </td>
                <td className="px-4 py-2"><RoleBadge role={u.role} /></td>
                <td className="px-4 py-2">
                  <div className="flex flex-wrap gap-1">
                    {u.passwordHash && <Badge>Password</Badge>}
                    {u.accounts.some((a) => a.provider === "google") && <Badge>Google</Badge>}
                    {!u.emailVerified && <Badge tone="warn">Not confirmed</Badge>}
                  </div>
                </td>
                <td className="px-4 py-2 text-right tabular-nums">{u._count.alerts}</td>
                <td className="px-4 py-2 text-right tabular-nums">{u._count.savedProducts}</td>
                <td className="px-4 py-2 text-xs text-fg-muted"><RelativeTime iso={u.createdAt.toISOString()} /></td>
                <td className="px-4 py-2 text-xs text-fg-muted">{u.lastLoginAt ? <RelativeTime iso={u.lastLoginAt.toISOString()} /> : "never"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={page} perPage={PER_PAGE} total={total} noun="users" href={(p) => withQuery("/admin/users", cleanParams({ ...params, page: p > 1 ? String(p) : "" }))} />
    </>
  );
}
