import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { authConfig } from "@/auth.config";
import { linkGoogleAccount } from "@/lib/auth/google";
import { verifyPassword } from "@/lib/auth/password";
import { loginSchema } from "@/lib/auth/validators";
import { db } from "@/lib/db";
import { env, googleEnabled } from "@/lib/env";
import { clientIp, rateLimit, resetRateLimit } from "@/lib/rate-limit";

class TooManyAttempts extends CredentialsSignin {
  code = "rate_limited";
}

const LOGIN_WINDOW_SEC = 15 * 60;

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  secret: env.AUTH_SECRET,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw, request) {
        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;

        // 5 wrong passwords per e-mail and 30 attempts per IP every 15 minutes.
        const ip = clientIp(request.headers);
        const [byEmail, byIp] = await Promise.all([
          rateLimit(`login:email:${email}`, 5, LOGIN_WINDOW_SEC),
          rateLimit(`login:ip:${ip}`, 30, LOGIN_WINDOW_SEC),
        ]);
        if (!byEmail.ok || !byIp.ok) throw new TooManyAttempts();

        const user = await db.user.findUnique({
          where: { email },
          select: { id: true, name: true, email: true, image: true, role: true, passwordHash: true },
        });
        const valid = await verifyPassword(user?.passwordHash, password);
        if (!user || !valid) return null;

        await resetRateLimit(`login:email:${email}`);
        await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
        return { id: user.id, name: user.name, email: user.email, image: user.image, role: user.role };
      },
    }),
    ...(googleEnabled
      ? [Google({ clientId: env.AUTH_GOOGLE_ID, clientSecret: env.AUTH_GOOGLE_SECRET })]
      : []),
  ],
  callbacks: {
    ...authConfig.callbacks,

    async signIn({ account, profile }) {
      if (account?.provider === "google") return linkGoogleAccount(account, profile);
      return true;
    },

    /**
     * Runs on sign-in and on every session read. It re-reads the user so that a
     * role change, password change, "log out everywhere" or deleted account takes
     * effect immediately (tokenVersion mismatch → session is dropped).
     */
    async jwt({ token, user, account }) {
      if (user) {
        if (account?.provider === "google") {
          const link = await db.account.findUnique({
            where: { provider_providerAccountId: { provider: "google", providerAccountId: account.providerAccountId } },
            select: { userId: true },
          });
          if (!link) return null;
          token.sub = link.userId;
        } else {
          token.sub = user.id;
        }
      }
      if (!token.sub) return null;

      const current = await db.user.findUnique({
        where: { id: token.sub },
        select: { name: true, email: true, image: true, role: true, tokenVersion: true },
      });
      if (!current) return null;

      if (user) token.tv = current.tokenVersion;
      else if (token.tv !== current.tokenVersion) return null;

      token.role = current.role;
      token.name = current.name;
      token.email = current.email;
      token.picture = current.image;
      return token;
    },
  },
});
