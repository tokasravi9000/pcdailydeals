import "server-only";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { sendMail } from "@/lib/email";
import { resetPasswordTemplate, verifyEmailTemplate } from "@/lib/email/templates";
import { randomToken, sha256 } from "./tokens";

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

/** Creates a fresh verification link (older ones are removed) and e-mails it. */
export async function sendVerificationEmail(user: { email: string; name: string | null }) {
  const token = randomToken();
  await db.$transaction([
    db.verificationToken.deleteMany({ where: { identifier: user.email } }),
    db.verificationToken.create({
      data: { identifier: user.email, token: sha256(token), expires: new Date(Date.now() + DAY) },
    }),
  ]);
  const url = `${env.APP_URL}/verify-email?token=${token}`;
  await sendMail({ to: user.email, ...verifyEmailTemplate(user.name, url) });
}

/** Creates a single-use, 1-hour reset link and e-mails it. */
export async function sendPasswordResetEmail(user: { id: string; email: string }) {
  const token = randomToken();
  await db.$transaction([
    db.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
    db.passwordResetToken.create({
      data: { userId: user.id, tokenHash: sha256(token), expires: new Date(Date.now() + HOUR) },
    }),
  ]);
  const url = `${env.APP_URL}/reset-password?token=${token}`;
  await sendMail({ to: user.email, ...resetPasswordTemplate(url) });
}
