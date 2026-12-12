import "server-only";
import { esc, layout } from "@/lib/email/templates";
import { formatINR } from "@/lib/money";

const unsubscribeHtml = (url: string) =>
  `<br><br><a href="${esc(url)}" style="color:#6b6f8a">Stop this alert</a>`;

export function alertConfirmTemplate(a: { productName: string; target: number; confirmUrl: string; unsubscribeUrl: string }) {
  return {
    subject: `Confirm your price alert for ${a.productName}`,
    html: layout(
      "Confirm your price alert",
      `You asked us to e-mail you when <strong>${esc(a.productName)}</strong> costs <strong>${esc(formatINR(a.target))}</strong> or less. Please confirm that this is your e-mail address.`,
      { label: "Confirm price alert", url: a.confirmUrl },
      "The link is valid for 7 days. If you didn't ask for this, ignore this e-mail and nothing will be sent.",
    ),
    text:
      `You asked us to e-mail you when ${a.productName} costs ${formatINR(a.target)} or less.\n\n` +
      `Confirm the price alert:\n${a.confirmUrl}\n\nThe link is valid for 7 days. If you didn't ask for this, ignore this e-mail.`,
  };
}

export function priceDropTemplate(a: {
  productName: string;
  price: number;
  target: number;
  shopName: string | null;
  lowestEver: number | null;
  productUrl: string;
  unsubscribeUrl: string;
}) {
  const at = a.shopName ? ` at ${a.shopName}` : "";
  const ever = a.lowestEver !== null && a.price <= a.lowestEver ? " That's the lowest price we have ever seen." : "";
  return {
    subject: `Price drop: ${a.productName} is now ${formatINR(a.price)}`,
    html: layout(
      `Now ${formatINR(a.price)}${at}`,
      `<strong>${esc(a.productName)}</strong> dropped to <strong>${esc(formatINR(a.price))}</strong>${esc(at)} (incl. shipping). Your target was ${esc(formatINR(a.target))}.${esc(ever)}<br><br>Prices can change quickly; the shop's price at checkout applies. This alert has now stopped; set a new one on the product page if you want to keep watching.`,
      { label: "See all prices", url: a.productUrl },
      "You get this e-mail because you set a price alert on PCdailydeals.",
      unsubscribeHtml(a.unsubscribeUrl),
    ),
    text:
      `${a.productName} dropped to ${formatINR(a.price)}${at} (incl. shipping). Your target was ${formatINR(a.target)}.${ever}\n\n` +
      `See all prices: ${a.productUrl}\n\nThis alert has now stopped. Stop alerts: ${a.unsubscribeUrl}`,
  };
}
