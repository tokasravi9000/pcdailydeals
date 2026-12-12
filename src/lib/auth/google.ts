import "server-only";
import type { Account, Profile } from "next-auth";
import { db } from "@/lib/db";

/**
 * Called on every Google sign-in. Creates the user on first visit, or links Google
 * to an existing account with the same e-mail.
 *
 * Linking is safe because Google has verified the address. One extra rule protects
 * against "pre-account hijacking": if someone registered that e-mail with a password
 * but never verified it, the unverified password is removed and all sessions end, so
 * only the real owner of the mailbox keeps access. They can set a new password later.
 */
export async function linkGoogleAccount(account: Account, profile: Profile | undefined) {
  const email = profile?.email?.toLowerCase();
  if (!email || profile?.email_verified !== true) return "/login?error=google_unverified";

  const providerAccountId = account.providerAccountId;
  const existingLink = await db.account.findUnique({
    where: { provider_providerAccountId: { provider: "google", providerAccountId } },
    select: { userId: true },
  });
  if (existingLink) {
    await db.user.update({ where: { id: existingLink.userId }, data: { lastLoginAt: new Date() } });
    return true;
  }

  const accountData = {
    type: account.type,
    provider: "google",
    providerAccountId,
    access_token: account.access_token,
    refresh_token: account.refresh_token,
    expires_at: account.expires_at,
    token_type: account.token_type,
    scope: account.scope,
    id_token: account.id_token,
  };

  const user = await db.user.findUnique({ where: { email }, select: { id: true, emailVerified: true, image: true, name: true } });
  if (user) {
    await db.user.update({
      where: { id: user.id },
      data: {
        lastLoginAt: new Date(),
        name: user.name ?? profile.name ?? null,
        image: user.image ?? (typeof profile.picture === "string" ? profile.picture : null),
        ...(user.emailVerified
          ? {}
          : { emailVerified: new Date(), passwordHash: null, tokenVersion: { increment: 1 } }),
        accounts: { create: accountData },
      },
    });
    return true;
  }

  await db.user.create({
    data: {
      email,
      name: profile.name ?? null,
      image: typeof profile.picture === "string" ? profile.picture : null,
      emailVerified: new Date(),
      lastLoginAt: new Date(),
      accounts: { create: accountData },
    },
  });
  return true;
}
