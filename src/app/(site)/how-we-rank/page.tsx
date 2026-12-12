import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/legal-page";
import { DEAL_RULES } from "@/lib/deals/compute";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "How we rank offers",
  description: "Offers on PCdailydeals are sorted by total price including GST and shipping. Commission and payment never change the order.",
  alternates: { canonical: "/how-we-rank" },
};

export default function HowWeRankPage() {
  return (
    <LegalPage
      title="How we rank offers"
      template={false}
      updated={SITE.legalUpdated}
      intro="On every product page, offers are sorted by one rule that is the same for every shop. Nobody can pay to move up."
    >
      <h2>The order of offers</h2>
      <ol>
        <li>
          <strong>In stock first.</strong> Offers the shop marks as out of stock go to the end of the list.
        </li>
        <li>
          <strong>Then by total price</strong>, lowest first. Total price = the price including GST + shipping to you, as the shop tells us. When a
          shop does not tell us its shipping cost, we show that next to the offer.
        </li>
        <li>
          <strong>Equal totals</strong> are listed alphabetically by shop name.
        </li>
      </ol>
      <p>
        The &ldquo;Best price&rdquo; label goes to the first offer of this list. Shop ratings, delivery time and seller type are shown for your information;
        they do not change the order.
      </p>

      <h2>What never changes the order</h2>
      <ul>
        <li>whether we earn a commission from the shop (see <Link href="/affiliate-disclosure">affiliate disclosure</Link>);</li>
        <li>payment of any kind: we do not sell positions;</li>
        <li>how large the commission is.</li>
      </ul>

      <h2>Category lists and search</h2>
      <p>
        Category pages are sorted the way you choose: most shops, price (low to high or high to low), biggest price drop or newest. The price shown
        there is the product&apos;s lowest total price. Search results are sorted by how well the product matches your words; when matches are equally
        good, products in stock and sold by more shops come first.
      </p>

      <h2>Price drops</h2>
      <p>
        A product counts as a price drop when its lowest price fell by at least {Math.round(DEAL_RULES.minDrop * 100)}% and ₹
        {(DEAL_RULES.minDropPaise / 100).toLocaleString("en-IN")} and is also at least {Math.round(DEAL_RULES.belowAvg30 * 100)}% below its 30-day average. A price that only returns to normal after going up
        is not a deal.
      </p>

      <h2>Where prices come from</h2>
      <p>
        Prices come from shop product feeds, affiliate networks and, for some shops, from their product pages checked by our <Link href="/bot">price checker</Link>.
        Each product page shows when prices were last updated. The price at the shop&apos;s checkout is the one that counts.
      </p>
    </LegalPage>
  );
}
