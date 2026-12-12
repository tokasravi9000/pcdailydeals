import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/legal-page";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Grievance redressal",
  description: "Contact our Grievance Officer under the IT Rules 2021 and the DPDP Act 2023, and the time limits for an answer.",
  alternates: { canonical: "/grievance" },
};

export default function GrievancePage() {
  return (
    <LegalPage
      title="Grievance redressal"
      updated={SITE.legalUpdated}
      intro="If something on the site is wrong, unlawful or about you, or you want to use your data protection rights, write to our Grievance Officer."
    >
      <h2>Grievance Officer</h2>
      <table>
        <tbody>
          <tr>
            <th scope="row">Name</th>
            <td>{SITE.grievance.name}</td>
          </tr>
          <tr>
            <th scope="row">E-mail</th>
            <td>
              <a href={`mailto:${SITE.grievance.email}`}>{SITE.grievance.email}</a>
            </td>
          </tr>
          <tr>
            <th scope="row">Post</th>
            <td>
              {SITE.operator}, {SITE.address}
            </td>
          </tr>
        </tbody>
      </table>
      <p>
        Appointed under Rule 3(2) of the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021 and as the contact
        for questions about personal data under the Digital Personal Data Protection Act, 2023.
      </p>

      <h2>Time limits</h2>
      <ul>
        <li>We acknowledge your complaint within 24 hours.</li>
        <li>We resolve it within 15 days of receiving it.</li>
        <li>Requests to remove content that exposes a person&apos;s private areas or impersonates someone: we act within 24 hours.</li>
        <li>Requests about your personal data (access, correction, erasure): within 30 days at the latest.</li>
      </ul>

      <h2>What to include</h2>
      <ul>
        <li>your name and how we can reach you;</li>
        <li>the page address (URL) and what is wrong, or which of your rights you want to use;</li>
        <li>for wrong prices: the shop, the price you saw there and when.</li>
      </ul>

      <h2>If you are not satisfied</h2>
      <p>
        You can complain to the Data Protection Board of India about personal data, or use the remedies under the Consumer Protection Act, 2019. For
        price mistakes, also tell the shop: it sets the price. See also our <Link href="/privacy">privacy policy</Link> and{" "}
        <Link href="/terms">terms of use</Link>.
      </p>
    </LegalPage>
  );
}
