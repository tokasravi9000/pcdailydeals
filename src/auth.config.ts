import type { NextAuthConfig } from "next-auth";

/**
 * Shared, database-free Auth.js config. The proxy (src/proxy.ts) uses only this,
 * so it stays fast; providers and DB checks live in src/auth.ts.
 */
export const authConfig = {
  pages: { signIn: "/login", error: "/login" },
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  providers: [],
  callbacks: {
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      session.user.role = token.role ?? "USER";
      return session;
    },
  },
} satisfies NextAuthConfig;
