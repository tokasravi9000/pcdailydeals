/** All amounts are INR in paise (₹1 = 100 paise). */

const whole = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
const exact = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** ₹1,23,456 — drops paise when the amount is whole rupees. */
export function formatINR(paise: number): string {
  return paise % 100 === 0 ? whole.format(paise / 100) : exact.format(paise / 100);
}

/** "12999.50" or "₹12,999" → 1299950 paise. Returns null for invalid input. */
export function parseINR(input: string | number): number | null {
  const n = typeof input === "number" ? input : Number(String(input).replace(/[₹,\s]/g, ""));
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

export const rupees = (r: number) => Math.round(r * 100);
