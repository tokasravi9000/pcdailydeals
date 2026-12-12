import { isSafeKey, storage } from "@/lib/storage";

/**
 * Serves uploaded files in development and on simple setups. In production Nginx serves
 * /uploads straight from disk (see docs, phase 9), so this route is rarely hit there.
 */
export async function GET(_req: Request, ctx: RouteContext<"/uploads/[...path]">) {
  const { path } = await ctx.params;
  const key = path.join("/");
  if (!isSafeKey(key) || !key.endsWith(".webp")) return new Response("Not found", { status: 404 });
  const data = await storage().get(key);
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(data), {
    headers: {
      "content-type": "image/webp",
      // Keys are random and never reused, so files can be cached forever.
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    },
  });
}
