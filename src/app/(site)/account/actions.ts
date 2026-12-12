"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { signIn, signOut } from "@/auth";
import { sendVerificationEmail } from "@/lib/auth/emails";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { requireUser } from "@/lib/auth/session";
import { nameSchema, passwordSchema, type FormState } from "@/lib/auth/validators";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";

const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
};

export async function updateProfileAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = nameSchema.safeParse(str(fd, "name"));
  if (!parsed.success) return { errors: { name: parsed.error.issues.map((i) => i.message) } };
  await db.user.update({ where: { id: user.id }, data: { name: parsed.data } });
  return { ok: true, message: "Name saved." };
}

/** Change a password, or set the first one on a Google-only account. */
export async function changePasswordAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const sessionUser = await requireUser();
  const user = await db.user.findUniqueOrThrow({
    where: { id: sessionUser.id },
    select: { id: true, email: true, passwordHash: true },
  });

  const errors: Record<string, string[]> = {};
  if (user.passwordHash) {
    const limit = await rateLimit(`pwchange:${user.id}`, 5, 15 * 60);
    if (!limit.ok) return { message: "Too many attempts. Try again in 15 minutes." };
    if (!(await verifyPassword(user.passwordHash, str(fd, "current")))) {
      errors.current = ["Your current password is wrong."];
    }
  }
  const parsed = passwordSchema.safeParse(str(fd, "password"));
  if (!parsed.success) errors.password = parsed.error.issues.map((i) => i.message);
  else if (parsed.data.toLowerCase() === user.email) errors.password = ["Your password can't be your e-mail address."];
  if (str(fd, "password") !== str(fd, "confirm")) errors.confirm = ["The passwords don't match."];
  if (Object.keys(errors).length || !parsed.success) return { errors };

  // New tokenVersion logs out every other device; then sign this browser in again.
  await db.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(parsed.data), tokenVersion: { increment: 1 } },
  });
  await signIn("credentials", { email: user.email, password: parsed.data, redirect: false });
  return { ok: true, message: user.passwordHash ? "Password changed. Other devices were logged out." : "Password set. You can now log in with your e-mail too." };
}

export async function resendVerificationAction(): Promise<FormState> {
  const sessionUser = await requireUser();
  const user = await db.user.findUniqueOrThrow({
    where: { id: sessionUser.id },
    select: { email: true, name: true, emailVerified: true },
  });
  if (user.emailVerified) return { ok: true, message: "Your e-mail is already confirmed." };
  const limit = await rateLimit(`verify-resend:${sessionUser.id}`, 3, 60 * 60);
  if (!limit.ok) return { message: "You've asked for several e-mails already. Try again in an hour." };
  await sendVerificationEmail(user);
  return { ok: true, message: `We sent a new confirmation link to ${user.email}.` };
}

export async function signOutEverywhereAction() {
  const user = await requireUser();
  await db.user.update({ where: { id: user.id }, data: { tokenVersion: { increment: 1 } } });
  await signOut({ redirectTo: "/login" });
}

export async function deleteAccountAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const sessionUser = await requireUser();
  const user = await db.user.findUniqueOrThrow({
    where: { id: sessionUser.id },
    select: { id: true, email: true, role: true, passwordHash: true, emailVerified: true },
  });
  if (user.role === "ADMIN") {
    const admins = await db.user.count({ where: { role: "ADMIN" } });
    if (admins <= 1) return { message: "You are the only admin. Make someone else an admin before deleting this account." };
  }
  const confirm = z.string().safeParse(fd.get("confirm"));
  if (user.passwordHash) {
    if (!(await verifyPassword(user.passwordHash, confirm.data ?? ""))) return { errors: { confirm: ["Your password is wrong."] } };
  } else if ((confirm.data ?? "").trim().toLowerCase() !== user.email) {
    return { errors: { confirm: ["Type your e-mail address exactly to confirm."] } };
  }

  // Cascades remove Google links, tokens, saved products, alerts and builds; clicks keep no user link.
  // Guest alerts to the same (confirmed) address go too: the person asked to be forgotten.
  await db.$transaction([
    ...(user.emailVerified ? [db.priceAlert.deleteMany({ where: { email: user.email } })] : []),
    db.user.delete({ where: { id: user.id } }),
  ]);
  await signOut({ redirect: false });
  redirect("/");
}
