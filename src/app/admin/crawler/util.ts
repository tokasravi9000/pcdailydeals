import type { RunStatus } from "@/generated/prisma/enums";

/** Local test shops are plain http; real shops https. */
export const protocolOf = (domain: string): "http:" | "https:" => (/^(localhost|127\.0\.0\.1)(:|$)/.test(domain) ? "http:" : "https:");

/** Product pages are added on Admin → Shop pages; the Crawler page allows domains and shows runs. */
export const TABS = ["domains", "runs"] as const;
export type CrawlerTab = (typeof TABS)[number];
export const isTab = (v: unknown): v is CrawlerTab => TABS.includes(v as CrawlerTab);

/** Help (docs/user-guide.md rendered at /admin/help) anchors, one per step. */
export const HELP = {
  domains: "/admin/help#crawler",
  runs: "/admin/help#crawler",
  result: "/admin/help#shop-pages",
} as const;

export function duration(a: Date | string, b: Date | string | null) {
  if (!b) return "";
  const s = Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

export function minutes(seconds: number) {
  if (seconds < 60) return "under a minute";
  const m = Math.round(seconds / 60);
  return m < 90 ? `${m} minute${m === 1 ? "" : "s"}` : `${(seconds / 3600).toFixed(1)} hours`;
}

/** A crawler as the lists show it (serialisable). */
export type CrawlerRow = {
  id: string;
  name: string;
  shopId: string | null;
  shopName: string | null;
  pages: number;
  browser: boolean;
  schedule: string | null;
  enabled: boolean;
  lastRunAt: string | null;
  lastStatus: RunStatus | null;
  active: boolean;
};

export type RunRow = {
  id: string;
  status: RunStatus;
  startedAt: string;
  finishedAt: string | null;
  message: string | null;
  rowsRead: number;
  created: number;
  updated: number;
  unchanged: number;
  duplicates: number;
  failed: number;
  vanished: number;
  errors: { row: number; field?: string; message: string }[];
};
