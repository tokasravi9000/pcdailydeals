import { getCurrentUser } from "@/lib/auth/session";
import { FEED_TEMPLATES, feedTemplate } from "@/lib/feeds/templates";
import type { FeedFormat } from "@/lib/feeds/fields";

/** Starter feed files for "New source" (admins only, like the feeds pages). */
export async function GET(_req: Request, { params }: RouteContext<"/admin/sources/templates/[file]">) {
  const user = await getCurrentUser();
  if (user?.role !== "ADMIN") return new Response("Not found", { status: 404 });
  const { file } = await params;
  const format = (Object.keys(FEED_TEMPLATES) as FeedFormat[]).find((f) => FEED_TEMPLATES[f].file === file);
  if (!format) return new Response("Not found", { status: 404 });
  const t = feedTemplate(format);
  return new Response(t.body, {
    headers: {
      "Content-Type": t.type,
      "Content-Disposition": `attachment; filename="${t.file}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
