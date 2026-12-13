import Script from "next/script";
import { Suspense } from "react";
import { CompareBar } from "@/components/compare/compare-ui";
import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { CookieConsent } from "@/components/legal/cookie-consent";

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2">
        Skip to content
      </a>
      <Header />
      <main id="main" className="flex-1">
        {children}
      </main>
      <Footer />
      <Suspense fallback={null}>
        <CompareBar />
      </Suspense>
      <CookieConsent />
      {/* Cuelinks: turns plain links to other websites into affiliate links when clicked. Sets no cookies.
          "Go to shop" buttons point to /api/go on this site, so it leaves them alone. */}
      <Script id="cuelinks" strategy="lazyOnload">
        {`var cId = "342155";
(function () {
  var s = document.createElement("script");
  s.async = true;
  s.src = "https://cdn0.cuelinks.com/js/cuelinksv2.js";
  document.body.appendChild(s);
})();`}
      </Script>
    </>
  );
}
