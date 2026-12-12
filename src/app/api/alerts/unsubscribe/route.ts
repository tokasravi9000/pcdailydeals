import { NextResponse, type NextRequest } from "next/server";
import { AlertError, unsubscribe } from "@/lib/alerts/service";

/**
 * One-click unsubscribe (RFC 8058): mail apps POST here when someone presses their
 * "Unsubscribe" button. A plain visit (GET) goes to the page with a button instead.
 */
export async function POST(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  try {
    await unsubscribe(token, false);
    return new NextResponse("Unsubscribed.", { status: 200, headers: { "X-Robots-Tag": "noindex" } });
  } catch (e) {
    if (e instanceof AlertError) return new NextResponse(e.message, { status: 404 });
    throw e;
  }
}

export function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  return NextResponse.redirect(new URL(`/alerts/unsubscribe?token=${encodeURIComponent(token)}`, request.nextUrl), 303);
}
