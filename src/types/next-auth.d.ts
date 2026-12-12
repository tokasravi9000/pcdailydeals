import type { DefaultSession } from "next-auth";

type Role = "USER" | "EDITOR" | "ADMIN";

declare module "next-auth" {
  interface Session {
    user: { id: string; role: Role } & DefaultSession["user"];
  }
  interface User {
    role?: Role;
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    role?: Role;
    /** User.tokenVersion at sign-in; a mismatch ends the session. */
    tv?: number;
  }
}
