import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/legal-page";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Affiliate disclosure",
  description: "How PCdailydeals earns money: affiliate commissions from shops, which never change how offers are ranked.",
  alternates: { canonical: "/affiliate-disclosure" },
};

export default function AffiliateDisclosurePage() {
  return (
    <LegalPage
      title="Affiliate disclosure"
      updated={SITE.legalUpdated}
      intro="We may earn a commission when you buy through links on this site. Here is what that means for you."
    >
      <h2>How we earn money</h2>
      <p>
        {SITE.name} is free to use. Many links to shops (&ldquo;Go to shop&rdquo;) are affiliate links: when you click one and then buy something, the shop
        or its affiliate network may pay us a commission. You pay the same price as anyone else. Affiliate links are marked for search engines with{" "}
        <code>rel=&quot;sponsored&quot;</code>.
      </p>

      <h2>What it does not change</h2>
      <ul>
        <li>
          <strong>Ranking.</strong> Offers are always sorted by total price including shipping, whether or not we earn a commission from the shop. See{" "}
          <Link href="/how-we-rank">How we rank offers</Link>.
        </li>
        <li>
          <strong>Which shops are shown.</strong> We list shops without an affiliate agreement too, as long as we can get reliable prices.
        </li>
        <li>
          <strong>Price history and deals.</strong> These are calculated from recorded prices only.
        </li>
      </ul>

      <h2>Paid placements</h2>
      <p>
        We do not sell positions in the price comparison. If we ever show a paid placement or sponsored content, it will be clearly labelled
        &ldquo;Ad&rdquo; or &ldquo;Sponsored&rdquo; where it appears, as the ASCI guidelines on online advertising require.
      </p>

      <h2>Questions</h2>
      <p>
        Write to <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>.
      </p>
    </LegalPage>
  );
}
