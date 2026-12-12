import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { auth } from "@/auth";

/** Data access layer for the signed-in user. Read once per request. */
export const getSession = cache(async () => {
  // Auth.js generates random values while decoding the session; mark this as
  // request-time work first so Next.js never tries to prerender it.
  await connection();
  return auth();
});

export async function getCurrentUser() {
  const session = await getSession();
  return session?.user ?? null;
}

export async function requireUser(returnTo = "/account") {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?callbackUrl=${encodeURIComponent(returnTo)}`);
  return user;
}

/** Roles that may open /admin. */
export const STAFF_ROLES = ["ADMIN", "EDITOR"] as const;
export const isStaff = (role: string | undefined | null) => role === "ADMIN" || role === "EDITOR";

/** Admin or editor: catalogue work (products, categories, brands, matching, offers). */
export async function requireStaff() {
  const user = await requireUser("/admin");
  if (!isStaff(user.role)) redirect("/");
  return user;
}

/** Admins only: users and roles, shops, feeds and sources, reports. Editors are sent to the dashboard. */
export async function requireAdmin() {
  const user = await requireStaff();
  if (user.role !== "ADMIN") redirect("/admin?denied=1");
  return user;
}
