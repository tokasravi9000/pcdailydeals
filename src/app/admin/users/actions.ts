"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { ActResult } from "@/components/admin/act-button";
import { audit } from "@/lib/admin/audit";
import type { FormState } from "@/lib/admin/form";
import { requireAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";

const ROLES = ["USER", "EDITOR", "ADMIN"] as const;
type Role = (typeof ROLES)[number];

/** There must always be at least one admin. */
async function isLastAdmin(userId: string) {
  const admins = await db.user.findMany({ where: { role: "ADMIN" }, select: { id: true }, take: 2 });
  return admins.length === 1 && admins[0].id === userId;
}

export async function setRoleAction(userId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const role = String(fd.get("role") ?? "") as Role;
  if (!ROLES.includes(role)) return { errors: { role: ["Pick a role."] } };
  const user = await db.user.findUnique({ where: { id: userId }, select: { role: true, email: true } });
  if (!user) return { message: "This user no longer exists." };
  if (user.role === role) return { ok: true, message: "No change.", values: { role } };
  if (userId === me.id) return { message: "You can't change your own role. Ask another admin.", values: { role: user.role } };
  if (user.role === "ADMIN" && (await isLastAdmin(userId))) return { message: "This is the last admin. Make someone else admin first.", values: { role: user.role } };
  // Staff need a confirmed e-mail: it is the account recovery path.
  if (role !== "USER") {
    const full = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { emailVerified: true } });
    if (!full.emailVerified) return { message: "This user hasn't confirmed their e-mail yet. Staff accounts need a confirmed address.", values: { role: user.role } };
  }
  await db.user.update({ where: { id: userId }, data: { role } });
  await audit(me.id, "user.role", "User", userId, { from: user.role, to: role });
  refresh();
  return { ok: true, message: `Role changed to ${role.toLowerCase()}. It applies on their next page load.`, values: { role } };
}

/** Ends every session of the user (their next request asks them to log in again). */
export async function signOutEverywhereAction(userId: string): Promise<ActResult> {
  const me = await requireAdmin();
  const u = await db.user.update({ where: { id: userId }, data: { tokenVersion: { increment: 1 } }, select: { id: true } }).catch(() => null);
  if (!u) return { ok: false, message: "This user no longer exists." };
  await audit(me.id, "user.sign-out-all", "User", userId);
  refresh();
  return { ok: true, message: userId === me.id ? "All your sessions ended. Log in again." : "All their sessions ended." };
}

/** Deletes the account and its alerts, saved products and builds. Clicks stay (anonymous). */
export async function deleteUserAction(userId: string): Promise<ActResult> {
  const me = await requireAdmin();
  if (userId === me.id) return { ok: false, message: "You can't delete your own account here. Use the account page." };
  const user = await db.user.findUnique({ where: { id: userId }, select: { email: true, role: true } });
  if (!user) return { ok: false, message: "This user no longer exists." };
  if (user.role === "ADMIN" && (await isLastAdmin(userId))) return { ok: false, message: "The last admin can't be deleted." };
  await db.user.delete({ where: { id: userId } });
  // The e-mail itself is personal data: the audit entry keeps only the role.
  await audit(me.id, "user.delete", "User", userId, { role: user.role });
  redirect("/admin/users?deleted=1");
}
