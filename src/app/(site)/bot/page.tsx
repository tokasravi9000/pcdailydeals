import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { CRAWL_LIMITS } from "@/lib/crawler/config";
import { BOT_USER_AGENT } from "@/lib/crawler/fetch";
import { BOT_TOKEN } from "@/lib/crawler/robots";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "PCdailydealsBot: our price checker",
  description: "What PCdailydealsBot is, what it reads from shop pages, how it respects robots.txt and how to block or contact it.",
  alternates: { canonical: "/bot" },
};

export default function BotPage() {
  return (
    <LegalPage
      title="PCdailydealsBot"
      template={false}
      intro="PCdailydealsBot checks the price, stock and shipping cost of products on Indian shop websites so we can compare them on PCdailydeals."
    >
      <h2>How to recognise it</h2>
      <p>Every request sends this user agent:</p>
      <p>
        <code className="block break-all rounded-xl bg-muted px-4 py-3">{BOT_USER_AGENT}</code>
      </p>
      <p>The robots.txt token is <code>{BOT_TOKEN}</code>.</p>

      <h2>What it does</h2>
      <ul>
        <li>It visits only shops whose terms we have checked, and only the product pages listed by our team. It does not follow links or crawl whole sites.</li>
        <li>It reads only the price, availability and shipping cost (plus the product name and EAN to match the product). It does not copy descriptions, reviews or images.</li>
        <li>It makes at most one request every {CRAWL_LIMITS.minDelayMs / 1000} seconds per site, slower if your robots.txt sets a <code>Crawl-delay</code>.</li>
        <li>It does not log in, fill in forms, add to cart or run checkout.</li>
        <li>Shops that offer a product feed or an affiliate API are read through that instead.</li>
      </ul>

      <h2>robots.txt</h2>
      <p>
        The bot follows robots.txt (RFC 9309). It reads it at most once a day. If robots.txt cannot be fetched because of a server error, the bot
        does not visit the site at all until it can.
      </p>
      <p>To block it from your whole site:</p>
      <pre className="mt-3 overflow-x-auto rounded-xl bg-muted px-4 py-3 font-mono text-[13px]">{`User-agent: ${BOT_TOKEN}\nDisallow: /`}</pre>
      <p>To slow it down:</p>
      <pre className="mt-3 overflow-x-auto rounded-xl bg-muted px-4 py-3 font-mono text-[13px]">{`User-agent: ${BOT_TOKEN}\nCrawl-delay: 60`}</pre>

      <h2>Contact</h2>
      <p>
        If the bot causes problems, or you would rather send us a product feed, write to <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>.
        We stop crawling a site on request.
      </p>
    </LegalPage>
  );
}
