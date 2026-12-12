"use server";

import { AuthError, CredentialsSignin } from "next-auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { signIn, signOut } from "@/auth";
import { sendPasswordResetEmail, sendVerificationEmail } from "@/lib/auth/emails";
import { hashPassword } from "@/lib/auth/password";
import { sha256 } from "@/lib/auth/tokens";
import {
  emailSchema,
  loginSchema,
  passwordSchema,
  registerSchema,
  type FormState,
} from "@/lib/auth/validators";
import { db } from "@/lib/db";
import { clientIp, rateLimit, resetRateLimit } from "@/lib/rate-limit";
import { safeRedirect } from "@/lib/safe-redirect";

const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
};

async function ip() {
  return clientIp(await headers());
}

// ── Log in ──────────────────────────────────────────────

export async function loginAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const values = { email: str(fd, "email") };
  const parsed = loginSchema.safeParse({ email: str(fd, "email"), password: str(fd, "password") });
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors, values };

  try {
    await signIn("credentials", { ...parsed.data, redirect: false });
  } catch (error) {
    if (error instanceof AuthError) {
      const rateLimited = error instanceof CredentialsSignin && error.code === "rate_limited";
      return {
        message: rateLimited
          ? "Too many attempts. Wait 15 minutes, or reset your password."
          : "Wrong e-mail or password.",
        values,
      };
    }
    throw error;
  }
  redirect(safeRedirect(str(fd, "callbackUrl")));
}

export async function googleSignInAction(fd: FormData) {
  await signIn("google", { redirectTo: safeRedirect(str(fd, "callbackUrl")) });
}

export async function signOutAction() {
  await signOut({ redirectTo: "/" });
}

// ── Register ────────────────────────────────────────────

export async function registerAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const values = { name: str(fd, "name"), email: str(fd, "email") };
  const parsed = registerSchema.safeParse({
    name: str(fd, "name"),
    email: str(fd, "email"),
    password: str(fd, "password"),
  });
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors, values };

  const limit = await rateLimit(`register:ip:${await ip()}`, 10, 60 * 60);
  if (!limit.ok) return { message: "Too many sign-ups from your network. Try again in an hour.", values };

  const { name, email, password } = parsed.data;
  const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    return {
      errors: { email: ["An account with this e-mail already exists. Log in or reset your password."] },
      values,
    };
  }

  const user = await db.user.create({
    data: { name, email, passwordHash: await hashPassword(password) },
    select: { email: true, name: true },
  });
  try {
    await sendVerificationEmail(user);
  } catch (e) {
    // The account is usable without verification; the user can resend from the account page.
    console.error("Failed to send verification e-mail", e);
  }

  await signIn("credentials", { email, password, redirect: false });
  redirect(safeRedirect(str(fd, "callbackUrl"), "/account?welcome=1"));
}

// ── Forgot / reset password ─────────────────────────────

const SENT_MESSAGE =
  "If an account exists for that e-mail, we've sent a link to reset the password. Check your inbox (and spam folder).";

export async function forgotPasswordAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const values = { email: str(fd, "email") };
  const parsed = emailSchema.safeParse(str(fd, "email"));
  if (!parsed.success) return { errors: { email: [parsed.error.issues[0].message] }, values };
  const email = parsed.data;

  const [byIp, byEmail] = await Promise.all([
    rateLimit(`forgot:ip:${await ip()}`, 10, 60 * 60),
    rateLimit(`forgot:email:${email}`, 3, 60 * 60),
  ]);
  // Same answer whether or not the limit was hit or the account exists (no e-mail enumeration).
  if (byIp.ok && byEmail.ok) {
    const user = await db.user.findUnique({ where: { email }, select: { id: true, email: true } });
    if (user) {
      try {
        await sendPasswordResetEmail(user);
      } catch (e) {
        console.error("Failed to send reset e-mail", e);
      }
    }
  }
  return { ok: true, message: SENT_MESSAGE };
}

export async function resetPasswordAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const token = str(fd, "token");
  const parsed = passwordSchema.safeParse(str(fd, "password"));
  if (!parsed.success) return { errors: { password: parsed.error.issues.map((i) => i.message) } };
  if (str(fd, "password") !== str(fd, "confirm")) return { errors: { confirm: ["The passwords don't match."] } };

  const record = token
    ? await db.passwordResetToken.findUnique({ where: { tokenHash: sha256(token) }, select: { id: true, userId: true, expires: true, usedAt: true } })
    : null;
  if (!record || record.usedAt || record.expires < new Date()) {
    return { message: "This reset link is invalid or has expired. Request a new one." };
  }

  const passwordHash = await hashPassword(parsed.data);
  const [user] = await db.$transaction([
    db.user.update({
      where: { id: record.userId },
      // The user proved they own the mailbox, so the e-mail counts as verified.
      data: { passwordHash, tokenVersion: { increment: 1 }, emailVerified: new Date() },
      select: { email: true },
    }),
    db.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
    db.passwordResetToken.deleteMany({ where: { userId: record.userId, usedAt: null } }),
  ]);
  // Owning the mailbox is proof enough: lift any wrong-password lockout.
  await resetRateLimit(`login:email:${user.email}`);
  redirect("/login?reset=1");
}

// ── Verify e-mail ───────────────────────────────────────

export async function verifyEmailAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const token = str(fd, "token");
  const record = token
    ? await db.verificationToken.findUnique({ where: { token: sha256(token) } })
    : null;
  if (!record || record.expires < new Date()) {
    return { message: "This confirmation link is invalid or has expired. Log in and send a new one from your account page." };
  }
  await db.$transaction([
    db.user.updateMany({ where: { email: record.identifier, emailVerified: null }, data: { emailVerified: new Date() } }),
    db.verificationToken.deleteMany({ where: { identifier: record.identifier } }),
  ]);
  return { ok: true, message: "Your e-mail address is confirmed. Thank you!" };
}
