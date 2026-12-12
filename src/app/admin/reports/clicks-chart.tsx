"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Day = { day: string; clicks: number; revenue: number };

const dayFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const longFmt = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

/** Clicks per day (bots excluded). One series, so no legend: the heading names it. */
export function ClicksChart({ data }: { data: Day[] }) {
  const total = data.reduce((s, d) => s + d.clicks, 0);
  const peak = data.reduce((a, b) => (b.clicks > a.clicks ? b : a), data[0] ?? { day: "", clicks: 0, revenue: 0 });
  return (
    <div>
      <div
        className="h-64 text-brand"
        role="img"
        aria-label={`Clicks per day: ${total.toLocaleString("en-IN")} in ${data.length} days${peak.clicks ? `, most on ${longFmt.format(new Date(peak.day))} (${peak.clicks})` : ""}. A table follows.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap={data.length > 120 ? 0 : 2}>
            <CartesianGrid vertical={false} stroke="var(--line)" strokeWidth={1} />
            <XAxis
              dataKey="day"
              tickFormatter={(d: string) => dayFmt.format(new Date(d))}
              tick={{ fill: "var(--fg-muted)", fontSize: 12 }}
              tickLine={false}
              axisLine={{ stroke: "var(--line)" }}
              minTickGap={28}
            />
            <YAxis width={44} allowDecimals={false} tick={{ fill: "var(--fg-muted)", fontSize: 12 }} tickLine={false} axisLine={false} />
            <Tooltip
              cursor={{ fill: "var(--muted)" }}
              content={({ active, payload }) => {
                const d = payload?.[0]?.payload as Day | undefined;
                if (!active || !d) return null;
                return (
                  <div className="rounded-xl border border-line bg-surface px-3 py-2 text-sm shadow-lg">
                    <p className="text-xs text-fg-muted">{longFmt.format(new Date(d.day))}</p>
                    <p className="font-semibold tabular-nums text-fg">{d.clicks.toLocaleString("en-IN")} clicks</p>
                    <p className="text-xs tabular-nums text-fg-muted">≈ {inr.format(d.revenue / 100)} est. revenue</p>
                  </div>
                );
              }}
            />
            <Bar dataKey="clicks" fill="currentColor" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-fg-muted">Show as table</summary>
        <div className="mt-2 max-h-72 overflow-y-auto rounded-xl border border-line">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-surface text-left text-xs uppercase tracking-wide text-fg-muted">
              <tr>
                <th scope="col" className="px-3 py-2 font-semibold">Day</th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">Clicks</th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">Est. revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {[...data].reverse().map((d) => (
                <tr key={d.day}>
                  <td className="px-3 py-1.5">{longFmt.format(new Date(d.day))}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{d.clicks.toLocaleString("en-IN")}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{inr.format(d.revenue / 100)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
