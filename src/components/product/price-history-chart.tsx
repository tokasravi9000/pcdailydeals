"use client";

import { useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import clsx from "clsx";

type Point = { d: number; p: number }; // d = day (ms, UTC midnight), p = lowest total in paise

const RANGES = [
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 365, label: "1 year" },
] as const;

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const inrCompact = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", notation: "compact", maximumFractionDigits: 1 });
const dayFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const longFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const monthFmt = new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });

/** Lowest price per bucket for the accessible table view. */
function tableRows(points: Point[], days: number) {
  if (days <= 30) return points.map((x) => ({ label: longFmt.format(x.d), p: x.p }));
  const buckets = new Map<string, { label: string; p: number }>();
  for (const x of points) {
    const date = new Date(x.d);
    const key =
      days <= 90
        ? String(Math.floor(x.d / (7 * 86_400_000)))
        : `${date.getUTCFullYear()}-${date.getUTCMonth()}`;
    const label = days <= 90 ? `Week of ${dayFmt.format(x.d)}` : monthFmt.format(x.d);
    const cur = buckets.get(key);
    if (!cur || x.p < cur.p) buckets.set(key, { label: cur?.label ?? label, p: Math.min(x.p, cur?.p ?? Infinity) });
  }
  return [...buckets.values()];
}

export function PriceHistoryChart({ points, productName }: { points: Point[]; productName: string }) {
  const [days, setDays] = useState<number>(90);
  const data = useMemo(() => {
    if (!points.length) return [];
    const last = points[points.length - 1].d;
    return points.filter((x) => x.d > last - days * 86_400_000).map((x) => ({ d: x.d, v: x.p / 100 }));
  }, [points, days]);
  // A step line ends at its last point; repeat today's price one day later so the
  // current price shows as a visible segment. Used for drawing only, not for stats.
  const plotted = useMemo(
    () => (data.length ? [...data, { d: data[data.length - 1].d + 86_400_000, v: data[data.length - 1].v }] : data),
    [data],
  );

  const stats = useMemo(() => {
    if (!data.length) return null;
    const values = data.map((x) => x.v);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const avg = values.reduce((s, v) => s + v, 0) / values.length;
    const minAt = data.find((x) => x.v === min)!.d;
    return { min, max, avg, minAt };
  }, [data]);

  if (!points.length) {
    return <p className="text-sm text-fg-muted">No price history yet — check back after the next price update.</p>;
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Time range" className="inline-flex rounded-xl border border-line bg-muted p-1">
          {RANGES.map((r) => (
            <button
              key={r.days}
              type="button"
              onClick={() => setDays(r.days)}
              aria-pressed={days === r.days}
              className={clsx(
                "h-8 rounded-lg px-3 text-sm font-semibold transition",
                days === r.days ? "bg-surface text-fg shadow-sm" : "text-fg-muted hover:text-fg",
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
        {stats && (
          <dl className="flex gap-5 text-sm">
            <div>
              <dt className="text-xs text-fg-muted">Lowest</dt>
              <dd className="font-semibold tabular-nums">{inr.format(stats.min)}</dd>
            </div>
            <div>
              <dt className="text-xs text-fg-muted">Average</dt>
              <dd className="font-semibold tabular-nums">{inr.format(stats.avg)}</dd>
            </div>
            <div>
              <dt className="text-xs text-fg-muted">Highest</dt>
              <dd className="font-semibold tabular-nums">{inr.format(stats.max)}</dd>
            </div>
          </dl>
        )}
      </div>

      <div
        className="mt-4 h-64 text-brand"
        role="img"
        aria-label={
          stats
            ? `Lowest price of ${productName} over the last ${days} days: between ${inr.format(stats.min)} and ${inr.format(stats.max)}, average ${inr.format(stats.avg)}.`
            : undefined
        }
      >
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={plotted} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" strokeWidth={1} />
            <XAxis
              dataKey="d"
              type="number"
              scale="time"
              domain={["dataMin", "dataMax"]}
              tickFormatter={(d: number) => (days > 120 ? monthFmt.format(d) : dayFmt.format(d))}
              tick={{ fill: "var(--fg-muted)", fontSize: 12 }}
              tickLine={false}
              axisLine={{ stroke: "var(--line)" }}
              minTickGap={32}
            />
            <YAxis
              width={64}
              tickFormatter={(v: number) => inrCompact.format(v)}
              tick={{ fill: "var(--fg-muted)", fontSize: 12 }}
              tickLine={false}
              axisLine={false}
              domain={[(min: number) => Math.floor(min * 0.95), (max: number) => Math.ceil(max * 1.03)]}
              allowDecimals={false}
            />
            <Tooltip
              cursor={{ stroke: "var(--fg-muted)", strokeWidth: 1 }}
              content={({ active, payload }) => {
                const hovered = payload?.[0]?.payload as { d: number; v: number } | undefined;
                if (!active || !hovered) return null;
                const lastReal = data[data.length - 1];
                const item = hovered.d > lastReal.d ? lastReal : hovered;
                return (
                  <div className="rounded-xl border border-line bg-surface px-3 py-2 text-sm shadow-lg">
                    <p className="text-xs text-fg-muted">{longFmt.format(item.d)}</p>
                    <p className="font-semibold tabular-nums text-fg">{inr.format(item.v)}</p>
                  </div>
                );
              }}
            />
            <Area
              type="stepAfter"
              dataKey="v"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              fill="currentColor"
              fillOpacity={0.1}
              isAnimationActive={false}
              activeDot={{ r: 4, fill: "currentColor", stroke: "var(--surface)", strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-semibold text-brand">Show as table</summary>
        <table className="mt-3 w-full max-w-md text-left">
          <caption className="sr-only">Lowest price of {productName} per period</caption>
          <thead>
            <tr className="border-b border-line text-xs text-fg-muted">
              <th scope="col" className="py-1.5 font-medium">Period</th>
              <th scope="col" className="py-1.5 text-right font-medium">Lowest price</th>
            </tr>
          </thead>
          <tbody>
            {tableRows(points.filter((x) => x.d > points[points.length - 1].d - days * 86_400_000), days).map((r) => (
              <tr key={r.label} className="border-b border-line/60">
                <td className="py-1.5">{r.label}</td>
                <td className="py-1.5 text-right tabular-nums">{inr.format(r.p / 100)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
