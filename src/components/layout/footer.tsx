import { Logo } from "@/components/brand/logo";
import Link from "next/link";
import { CookieSettingsButton } from "@/components/legal/cookie-consent";
import { getMenu } from "@/lib/catalog/categories";
import { getCopyrightYear } from "@/lib/catalog/queries";

export async function Footer() {
  const [tree, year] = await Promise.all([getMenu(), getCopyrightYear()]);

  return (
    <footer className="mt-20 bg-ink text-white/70">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid gap-10 md:grid-cols-[1.4fr_repeat(3,1fr)]">
          <div>
            <Logo tone="light" />
            <p className="mt-4 max-w-sm text-sm leading-6">
              Compare prices for PC components, laptops and software across Indian shops — with price history and
              price drop alerts.
            </p>
          </div>
          {tree.map((group) => (
            <div key={group.id}>
              <h2 className="text-sm font-semibold text-white">
                <Link href={group.path} className="hover:underline">
                  {group.name}
                </Link>
              </h2>
              <ul className="mt-3 space-y-2 text-sm">
                {group.children.map((c) => (
                  <li key={c.id}>
                    <Link href={c.path} className="hover:text-white">
                      {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-10 space-y-3 border-t border-white/10 pt-6 text-xs leading-5 text-white/55">
          <p>
            <strong className="text-white/80">Affiliate disclosure:</strong> we may earn a commission when you buy through
            links on this site, at no extra cost to you. It never changes how offers are ranked.{" "}
            <Link href="/affiliate-disclosure" className="underline hover:text-white">More</Link>
          </p>
          <p>
            Prices include GST and can change at the shop at any time. Always check the final price on the shop&apos;s site.{" "}
            <Link href="/how-we-rank" className="underline hover:text-white">How we rank offers</Link>
          </p>
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            <Link href="/deals" className="hover:text-white">Price drops</Link>
            <Link href="/shops" className="hover:text-white">Shops we compare</Link>
            <Link href="/search" className="hover:text-white">Search</Link>
            <Link href="/compare" className="hover:text-white">Compare products</Link>
          </p>
          <nav aria-label="Legal" className="flex flex-wrap gap-x-4 gap-y-1">
            <Link href="/privacy" className="hover:text-white">Privacy</Link>
            <Link href="/terms" className="hover:text-white">Terms</Link>
            <Link href="/cookies" className="hover:text-white">Cookies</Link>
            <CookieSettingsButton className="hover:text-white" />
            <Link href="/affiliate-disclosure" className="hover:text-white">Affiliate disclosure</Link>
            <Link href="/how-we-rank" className="hover:text-white">How we rank</Link>
            <Link href="/grievance" className="hover:text-white">Grievance officer</Link>
            <Link href="/contact" className="hover:text-white">Contact</Link>
            <Link href="/bot" className="hover:text-white">Our bot</Link>
          </nav>
          <p>© {year} PCdailydeals</p>
        </div>
      </div>
    </footer>
  );
}
