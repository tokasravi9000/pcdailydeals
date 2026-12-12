import { readFile } from "node:fs/promises";
import path from "node:path";
import { getCurrentUser, isStaff } from "@/lib/auth/session";
import { SCREENSHOT_RE, SCREENSHOTS_DIR } from "@/lib/help/guide";

/** Screenshots of the help guide. Staff only: they show the admin panel. */
export async function GET(_req: Request, { params }: RouteContext<"/admin/help/screenshots/[file]">) {
  const user = await getCurrentUser();
  if (!user || !isStaff(user.role)) return new Response("Not found", { status: 404 });
  const { file } = await params;
  if (!SCREENSHOT_RE.test(file)) return new Response("Not found", { status: 404 });
  try {
    const body = await readFile(path.join(SCREENSHOTS_DIR, file));
    return new Response(new Uint8Array(body), {
      headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=3600", "X-Robots-Tag": "noindex" },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
