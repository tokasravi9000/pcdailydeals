import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/legal-page";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms of use",
  description: "The terms for using PCdailydeals, a price comparison site for India.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms of use" updated={SITE.legalUpdated} intro={`By using ${SITE.name} you agree to these terms. Please read them; they are short.`}>
      <h2>1. What we do</h2>
      <p>
        {SITE.name}, run by {SITE.operator}, compares prices of PC components, laptops and software sold by Indian shops. We do not sell anything
        ourselves. When you buy, your contract is with the shop, and the shop&apos;s terms, prices, warranty and return rules apply.
      </p>

      <h2>2. Prices and information</h2>
      <ul>
        <li>Prices include GST as reported by the shop. Shipping is added when the shop tells us its cost.</li>
        <li>
          We update prices regularly and show when they were last checked, but shops can change prices and stock at any time. The price on the
          shop&apos;s website at checkout is the one that counts.
        </li>
        <li>Product details and specifications come from manufacturers and shops. We check them with care, but mistakes can happen.</li>
        <li>Price history and &ldquo;deal&rdquo; labels are based on the prices we recorded, not on every price that ever existed.</li>
      </ul>

      <h2>3. Ranking and affiliate links</h2>
      <p>
        Offers are ranked by total price as explained in <Link href="/how-we-rank">How we rank offers</Link>. Some links to shops are affiliate links:
        we may earn a commission when you buy through them. See the <Link href="/affiliate-disclosure">affiliate disclosure</Link>.
      </p>

      <h2>4. Your account and price alerts</h2>
      <ul>
        <li>Give a correct e-mail address and keep your password safe. You are responsible for what happens in your account.</li>
        <li>Price alerts are a free service without guarantee: an e-mail can arrive late or not at all, and the price may have changed by then.</li>
        <li>You can delete your account at any time under My account.</li>
      </ul>

      <h2>5. Acceptable use</h2>
      <p>Do not:</p>
      <ul>
        <li>copy the site or its data in bulk, or use bots or scrapers on it without our written permission;</li>
        <li>try to break, overload or get around the site&apos;s security or rate limits;</li>
        <li>create fake accounts or alerts, or use the site for anything unlawful.</li>
      </ul>
      <p>We may block access or close accounts that break these rules.</p>

      <h2>6. Content and trademarks</h2>
      <p>
        The site&apos;s design, texts and price history are ours. Product names, logos and trademarks belong to their owners and are used only to
        identify products and shops.
      </p>

      <h2>7. Liability</h2>
      <p>
        The site is provided &ldquo;as is&rdquo;. To the extent Indian law allows, we are not liable for losses from wrong or outdated prices, from
        purchases at shops, or from the site being unavailable. Nothing in these terms limits rights you have as a consumer under the Consumer
        Protection Act, 2019.
      </p>

      <h2>8. Complaints, law and courts</h2>
      <p>
        Complaints go to our Grievance Officer (see <Link href="/grievance">Grievance redressal</Link>). These terms are governed by the laws of India.
        Subject to your rights as a consumer, the courts at [city of registered office] have jurisdiction.
      </p>

      <h2>9. Changes</h2>
      <p>We may update these terms. The date above shows the latest version; using the site after a change means you accept it.</p>

      <h2>Contact</h2>
      <p>
        {SITE.operator}, {SITE.address}. E-mail: <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>.
      </p>
    </LegalPage>
  );
}
