import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/legal-page";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "What personal data PCdailydeals collects, why, how long it is kept and how to use your rights under India's DPDP Act 2023.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      updated={SITE.legalUpdated}
      intro="We collect as little personal data as we can. This page explains what we collect, why, and the rights you have under the Digital Personal Data Protection Act, 2023 and the DPDP Rules, 2025."
    >
      <h2>Who is responsible</h2>
      <p>
        {SITE.name} ({SITE.url}) is run by {SITE.operator}, {SITE.address} (&ldquo;we&rdquo;). We are the Data Fiduciary for the personal data
        described here. Questions and requests go to our Grievance Officer, {SITE.grievance.name}, at{" "}
        <a href={`mailto:${SITE.grievance.email}`}>{SITE.grievance.email}</a> (see <Link href="/grievance">Grievance redressal</Link>).
      </p>

      <h2>What we collect and why</h2>
      <table>
        <thead>
          <tr>
            <th>Data</th>
            <th>Purpose</th>
            <th>Basis</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Account: e-mail, name (optional), password (stored only as a one-way hash), sign-in with Google if you choose it</td>
            <td>Your account, saved products and price alerts; security (sign-in limits)</td>
            <td>Your consent when you register</td>
          </tr>
          <tr>
            <td>Price alerts: e-mail, product, target price</td>
            <td>Sending the price drop e-mail you asked for. Guests confirm the address first (double opt-in).</td>
            <td>Your consent; you can stop each alert with one click</td>
          </tr>
          <tr>
            <td>Clicks to shops: offer, page, time and a daily-changing hash of IP address and browser (no raw IP is stored)</td>
            <td>Counting clicks per shop, detecting bots and settling affiliate commission</td>
            <td>Legitimate use: running the service you use (Section 7)</td>
          </tr>
          <tr>
            <td>Technical logs: IP address, browser, pages requested</td>
            <td>Security, abuse prevention, fixing errors</td>
            <td>Legitimate use; kept briefly (see below)</td>
          </tr>
          <tr>
            <td>Messages you send us</td>
            <td>Answering you</td>
            <td>Your consent</td>
          </tr>
        </tbody>
      </table>
      <p>
        We do not sell personal data, do not build advertising profiles and do not use third-party advertising or tracking cookies. Comparison lists
        are stored only in your browser.
      </p>

      <h2>Cookies</h2>
      <p>
        We use only the cookies needed to sign you in, protect forms and remember your cookie choice. Details are on the{" "}
        <Link href="/cookies">cookie page</Link>. When you click through to a shop, that shop&apos;s own privacy policy and cookies apply.
      </p>

      <h2>Who receives data</h2>
      <ul>
        <li>Our hosting provider (servers and backups), acting as Data Processor under a contract.</li>
        <li>Our e-mail delivery provider, only to send e-mails you asked for.</li>
        <li>Google, only if you choose &ldquo;Sign in with Google&rdquo;.</li>
        <li>Authorities, when Indian law requires it.</li>
      </ul>
      <p>
        Shops and affiliate networks do not receive your name or e-mail from us. They see your visit after you click through, like any other visitor.
        Some processors may store data outside India; we only transfer data to countries not restricted by the Central Government.
      </p>

      <h2>How long we keep it</h2>
      <ul>
        <li>Account data: until you delete your account (Account → Delete account), which removes your alerts and saved products too.</li>
        <li>Unconfirmed guest alerts: deleted after 7 days. Stopped alerts: deleted after a while, at the latest with the account.</li>
        <li>Click records: kept for accounting with affiliate networks; the visitor hash cannot be traced back to a person.</li>
        <li>Technical logs: up to one year, as needed for security (and as required by the DPDP Rules for traffic data).</li>
        <li>Accounts unused for three years may be deleted after we warn you by e-mail at least 48 hours before.</li>
      </ul>

      <h2>Your rights</h2>
      <p>Under the DPDP Act you can:</p>
      <ul>
        <li>get a summary of the personal data we hold about you and how we use it;</li>
        <li>have it corrected, completed, updated or erased;</li>
        <li>withdraw consent at any time, as easily as you gave it (for example by deleting an alert or your account);</li>
        <li>nominate another person to use these rights if you die or become unable to;</li>
        <li>complain to our Grievance Officer, and if you are not satisfied, to the Data Protection Board of India.</li>
      </ul>
      <p>
        Most of this you can do yourself under <Link href="/account">My account</Link>. For anything else write to{" "}
        <a href={`mailto:${SITE.grievance.email}`}>{SITE.grievance.email}</a>. We may ask you to confirm it is your account. We answer within 30 days at
        the latest.
      </p>

      <h2>Children</h2>
      <p>
        Accounts and price alerts are meant for adults (18+). We do not knowingly process children&apos;s data. If a child has given us data without
        verifiable consent from a parent, write to us and we will delete it.
      </p>

      <h2>Security and breaches</h2>
      <p>
        We use encrypted connections (HTTPS), hashed passwords, limited admin access and backups. If a personal data breach happens, we inform the
        affected people and the Data Protection Board as the DPDP Rules require.
      </p>

      <h2>Changes</h2>
      <p>When we change this policy we update the date above. For important changes we tell account holders by e-mail.</p>
    </LegalPage>
  );
}
