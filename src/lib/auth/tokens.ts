import "server-only";
import { createHash, randomBytes } from "node:crypto";

/** URL-safe random token (256 bits). Send this to the user; store only its hash. */
export function randomToken() {
  return randomBytes(32).toString("base64url");
}

export function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}
