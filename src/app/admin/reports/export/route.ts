import { auth } from "@/auth";
import { getClickCsvRows, REPORT_RANGES } from "@/lib/admin/reports";

/** CSV of clicks per day and shop (admins only). Amounts in rupees. */
export async function GET(request: Request) {
  const session = await auth();
  if (session?.user?.role !== "ADMIN") return new Response("Forbidden", { status: 403 });
  const url = new URL(request.url);
  const d = Number(url.searchParams.get("days") ?? 30);
  const days = (REPORT_RANGES as readonly number[]).includes(d) ? d : 30;
  const shop = url.searchParams.get("shop") || undefined;
  const rows = await getClickCsvRows(days, shop);

  // Quote every text cell; a leading = + - @ would run as a formula in Excel, so prefix it.
  const cell = (v: string | number | null) => {
    if (v === null) return "";
    if (typeof v === "number") return String(v);
    const safe = /^[=+\-@]/.test(v) ? `'${v}` : v;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const header = ["date", "shop", "clicks", "visitors", "bot_clicks", "order_value_inr", "conversion_rate", "commission_rate", "est_revenue_inr"];
  const lines = rows.map((r) =>
    [r.day, r.shop, r.clicks, r.visitors, r.botClicks, (r.orderValuePaise / 100).toFixed(2), r.conversionRate, r.commissionRate, (r.estRevenuePaise / 100).toFixed(2)].map(cell).join(","),
  );
  const body = `${header.join(",")}\n${lines.join("\n")}\n`;
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="clicks-${days}d-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
