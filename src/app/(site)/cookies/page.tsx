import type { Metadata } from "next";
import Link from "next/link";
import { CookieSettingsButton } from "@/components/legal/cookie-consent";
import { LegalPage } from "@/components/legal/legal-page";
import { buttonClass } from "@/components/ui/button";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Cookies",
  description: "Which cookies and browser storage PCdailydeals uses, and how to change your choice.",
  alternates: { canonical: "/cookies" },
};

export default function CookiesPage() {
  return (
    <LegalPage title="Cookies" updated={SITE.legalUpdated} intro="We use as few cookies as possible and no advertising or third-party tracking cookies.">
      <h2>Necessary cookies</h2>
      <p>These are needed for the site to work. They are set only when the feature is used and cannot be switched off.</p>
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Purpose</th>
            <th>Kept for</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><code>authjs.session-token</code></td>
            <td>Keeps you signed in</td>
            <td>Until you sign out, at most 30 days</td>
          </tr>
          <tr>
            <td><code>authjs.csrf-token</code></td>
            <td>Protects sign-in forms against forged requests</td>
            <td>Browser session</td>
          </tr>
          <tr>
            <td><code>authjs.callback-url</code></td>
            <td>Returns you to the right page after signing in</td>
            <td>Browser session</td>
          </tr>
          <tr>
            <td><code>pcdd_consent</code></td>
            <td>Remembers your cookie choice</td>
            <td>1 year</td>
          </tr>
        </tbody>
      </table>
      <p>On the live site the sign-in cookies carry a <code>__Secure-</code> or <code>__Host-</code> prefix.</p>

      <h2>Browser storage</h2>
      <p>
        Your comparison list (&ldquo;Compare&rdquo;) is stored in your browser&apos;s local storage under <code>pcdd:compare</code>. It never leaves your device.
      </p>

      <h2>Optional cookies</h2>
      <p>
        We do not use any at the moment. If we add some (for example privacy-friendly statistics), they will be listed here and only used after you
        choose &ldquo;Allow optional cookies&rdquo;.
      </p>

      <h2>Shops</h2>
      <p>
        When you click through to a shop, the shop and its affiliate network may set their own cookies on their website, for example to credit a sale.
        Their privacy policies apply there.
      </p>

      <h2>Change your choice</h2>
      <p>
        <CookieSettingsButton className={buttonClass("secondary", "md")} />
      </p>
      <p>
        You can also delete cookies in your browser settings. More about your data: <Link href="/privacy">privacy policy</Link>.
      </p>
    </LegalPage>
  );
}
