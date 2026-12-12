import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/legal-page";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact",
  description: "How to reach PCdailydeals: general questions, shops and partners, wrong prices and complaints.",
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  return (
    <LegalPage title="Contact" template={false} intro="We read every message. Please pick the right address so it reaches the right person quickly.">
      <h2>General questions and feedback</h2>
      <p>
        <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>
      </p>

      <h2>A price or product is wrong</h2>
      <p>
        Write to <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a> with the page address and what you saw at the shop. Remember that the shop
        sets the price; the price at checkout is the one that counts.
      </p>

      <h2>Shops and partners</h2>
      <p>
        Want your shop compared, or send us a product feed instead of being crawled? Write to <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>.
        Information about our price checker is on the <Link href="/bot">bot page</Link>.
      </p>

      <h2>Complaints and personal data</h2>
      <p>
        Our Grievance Officer handles complaints and data protection requests: see <Link href="/grievance">Grievance redressal</Link>.
      </p>

      <h2>Address</h2>
      <p>
        {SITE.operator}
        <br />
        {SITE.address}
      </p>
    </LegalPage>
  );
}
