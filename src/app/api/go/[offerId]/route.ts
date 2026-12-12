import { NextResponse, type NextRequest } from "next/server";
import { outboundUrl } from "@/lib/affiliate/link";
import { sha256 } from "@/lib/auth/tokens";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { clientIp } from "@/lib/rate-limit";

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|curl|wget|python|headless|lighthouse/i;

/**
 * "Go to shop": records the click, then redirects to the shop (affiliate link).
 * No raw IP is stored — only a hash that changes daily, used to spot duplicates.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/go/[offerId]">) {
  const { offerId } = await ctx.params;
  const offer = await db.offer.findUnique({
    where: { id: offerId },
    select: {
      id: true, url: true, affiliateUrl: true, hidden: true, productId: true, total: true, shopId: true,
      shop: { select: { affiliateTemplate: true, active: true } },
    },
  });
  const target = offer && !offer.hidden && offer.shop.active ? outboundUrl(offer, offer.shop) : null;
  if (!offer || !target) {
    return new NextResponse("This offer is no longer available.", { status: 404, headers: { "X-Robots-Tag": "noindex" } });
  }

  const ua = request.headers.get("user-agent") ?? "";
  const day = new Date().toISOString().slice(0, 10);
  let pagePath: string | null = null;
  const referer = request.headers.get("referer");
  if (referer) {
    try {
      const r = new URL(referer);
      if (r.host === request.nextUrl.host) pagePath = r.pathname.slice(0, 300);
    } catch {
      // ignore malformed referer
    }
  }

  try {
    await db.click.create({
      data: {
        offerId: offer.id,
        productId: offer.productId,
        shopId: offer.shopId,
        visitorHash: sha256(`${clientIp(request.headers)}|${ua}|${day}|${env.AUTH_SECRET}`),
        total: offer.total,
        pagePath,
        isBot: BOT.test(ua) || !ua,
      },
    });
  } catch (e) {
    // Never block the visitor because tracking failed.
    console.error("click tracking failed", e);
  }

  return NextResponse.redirect(target, {
    status: 302,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
}
