import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { env } from "@/lib/env";

type Mail = { to: string; subject: string; html: string; text: string; headers?: Record<string, string> };

let transporter: Transporter | null | undefined;

function getTransport() {
  if (transporter !== undefined) return transporter;
  transporter = env.SMTP_HOST
    ? nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE,
        auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
      })
    : null;
  return transporter;
}

/**
 * Sends an e-mail through SMTP (Mailpit locally, Resend or any SMTP server in production).
 * Without SMTP_HOST the message is printed to the server log — handy before Docker is set up.
 */
export async function sendMail(mail: Mail) {
  const t = getTransport();
  if (!t) {
    console.info(
      `\n──── e-mail (SMTP_HOST not set, not sent) ────\nTo: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}\n──────────────────────────────────────────────\n`,
    );
    return;
  }
  await t.sendMail({ from: env.EMAIL_FROM, ...mail });
}
