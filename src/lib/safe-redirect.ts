/** Only allow same-site relative paths as post-login destinations (blocks open redirects). */
export function safeRedirect(target: unknown, fallback = "/account"): string {
  if (typeof target !== "string") return fallback;
  if (!target.startsWith("/") || target.startsWith("//") || target.startsWith("/\\")) return fallback;
  if (target.startsWith("/api/")) return fallback;
  return target;
}
