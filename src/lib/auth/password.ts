import "server-only";
import { hash, verify } from "@node-rs/argon2";

// @node-rs/argon2 defaults to argon2id, m=19 MiB, t=2, p=1 — the OWASP recommendation.

export function hashPassword(password: string) {
  return hash(password);
}

let dummyHash: Promise<string> | undefined;

/**
 * Verifies a password. When the user has no password (unknown e-mail or Google-only
 * account) a dummy hash is checked anyway, so response time doesn't reveal which
 * e-mails are registered.
 */
export async function verifyPassword(passwordHash: string | null | undefined, password: string) {
  if (!passwordHash) {
    dummyHash ??= hash("dummy-password-for-timing");
    await verify(await dummyHash, password).catch(() => false);
    return false;
  }
  return verify(passwordHash, password).catch(() => false);
}
