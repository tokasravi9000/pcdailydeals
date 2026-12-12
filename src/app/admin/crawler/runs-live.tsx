"use client";

import { ChevronRight, ListChecks } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { Badge } from "@/components/admin/page-header";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { RelativeTime } from "@/components/ui/relative-time";
import { selectClass } from "@/components/ui/styles";
import { OTHER_PROBLEM, PROBLEM_HELP } from "@/lib/crawler/schemas";
import { duration, type RunRow } from "./util";

const STATUS: Record<RunRow["status"], { label: string; tone: "muted" | "brand" | "best" | "warn" | "danger" }> = {
  QUEUED: { label: "Queued", tone: "muted" },
  RUNNING: { label: "Running", tone: "brand" },
  SUCCESS: { label: "Success", tone: "best" },
  PARTIAL: { label: "With errors", tone: "warn" },
  FAILED: { label: "Failed", tone: "danger" },
};
export const StatusBadge = ({ status }: { status: RunRow["status"] }) => <Badge tone={STATUS[status].tone}>{STATUS[status].label}</Badge>;

/** Re-renders the page from the server every 5 s while a run is queued or going. */
export function LivePoll({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(t);
  }, [active, router]);
  return null;
}

export function CrawlerPicker({ crawlers, value }: { crawlers: { id: string; name: string }[]; value: string }) {
  const router = useRouter();
  const id = useId();
  return (
    <div className="w-full sm:w-80">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">Crawler</label>
      <select id={id} value={value} onChange={(e) => router.push(`/admin/crawler?tab=runs&crawler=${e.target.value}`, { scroll: false })} className={selectClass}>
        {crawlers.map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
      </select>
    </div>
  );
}

type Group = { key: string; title: string; fix: string; items: RunRow["errors"] };

function groupProblems(errors: RunRow["errors"]): Group[] {
  const map = new Map<string, Group>();
  for (const e of errors) {
    // An unreadable robots.txt blocks the whole domain: a different fix than one blocked page.
    const field = e.field === "robots" && /nothing is crawled/.test(e.message) ? "robots-unreadable" : e.field;
    const key = field && PROBLEM_HELP[field] ? field : "other";
    const help = PROBLEM_HELP[key] ?? OTHER_PROBLEM;
    if (!map.has(key)) map.set(key, { key, ...help, items: [] });
    map.get(key)!.items.push(e);
  }
  // Real problems first, skipped duplicates and removed pages last.
  const order = ["domain", "robots-unreadable", "robots", "price", "fetch", "url", "other", "gone", "duplicate"];
  return [...map.values()].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
}

/** Runs of one crawler; a click opens its page problems grouped by reason, each with the fix. */
export function CrawlRuns({ runs, urls }: { runs: RunRow[]; urls: string[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const run = runs.find((r) => r.id === openId) ?? null;
  if (!runs.length) return <p className="text-sm text-fg-muted">No runs yet. Press “Run now”.</p>;
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-fg-muted">
            <tr>
              {["Started", "Duration", "Pages", "New", "Updated", "Errors", "Status", ""].map((h, i) => (
                <th key={i} scope="col" className={`py-2 pr-3 font-semibold ${i >= 2 && i <= 5 ? "text-right" : ""}`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {runs.map((r) => (
              <tr key={r.id} onClick={() => setOpenId(r.id)} className="cursor-pointer hover:bg-muted/50">
                <td className="py-2.5 pr-3"><RelativeTime iso={r.startedAt} /></td>
                <td className="py-2.5 pr-3 text-fg-muted">{r.finishedAt ? duration(r.startedAt, r.finishedAt) : "…"}</td>
                <td className="py-2.5 pr-3 text-right tabular-nums">{r.rowsRead}</td>
                <td className="py-2.5 pr-3 text-right tabular-nums">{r.created}</td>
                <td className="py-2.5 pr-3 text-right tabular-nums">{r.updated}</td>
                <td className={`py-2.5 pr-3 text-right tabular-nums ${r.failed ? "font-semibold text-danger" : ""}`}>{r.failed}</td>
                <td className="py-2.5 pr-3"><StatusBadge status={r.status} /></td>
                <td className="py-2.5 text-right">
                  <button type="button" onClick={() => setOpenId(r.id)} className="inline-flex items-center gap-0.5 text-xs font-medium text-brand hover:underline">
                    Details<ChevronRight className="size-3.5" aria-hidden />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Dialog open={run !== null} onOpenChange={(o) => !o && setOpenId(null)}>
        {run && (
          <DialogContent title="Run details" description={run.message ?? undefined} className="max-w-2xl">
            <RunDetails run={run} urls={urls} />
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

function RunDetails({ run, urls }: { run: RunRow; urls: string[] }) {
  const groups = groupProblems(run.errors);
  const stats: [string, number][] = [
    ["Pages read", run.rowsRead],
    ["New offers", run.created],
    ["Updated", run.updated],
    ["Unchanged", run.unchanged],
    ["Problems", run.failed],
    ["Gone (out of stock)", run.vanished],
  ];
  return (
    <div className="space-y-5 text-sm">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {stats.map(([k, n]) => (
          <div key={k} className="rounded-xl bg-muted px-3 py-2">
            <dt className="text-xs text-fg-muted">{k}</dt>
            <dd className="text-lg font-semibold tabular-nums">{n.toLocaleString("en-IN")}</dd>
          </div>
        ))}
      </dl>
      <Link
        href={`/admin/runs/${run.id}`}
        className="flex items-center justify-between gap-3 rounded-xl border border-brand/30 bg-brand-soft/50 px-4 py-3 font-semibold text-brand-strong hover:bg-brand-soft"
      >
        <span className="inline-flex items-center gap-2">
          <ListChecks className="size-4" aria-hidden /> See what changed: which products, old → new price and stock
        </span>
        <ChevronRight className="size-4" aria-hidden />
      </Link>
      {groups.length === 0 ? (
        <p className="text-fg-muted">{run.status === "RUNNING" || run.status === "QUEUED" ? "Still running; problems show up here as pages are read." : "No page problems in this run."}</p>
      ) : (
        <div className="space-y-3">
          {groups.map((g) => (
            <details key={g.key} open={groups.length <= 2} className="rounded-xl border border-line">
              <summary className="cursor-pointer px-4 py-3">
                <span className="font-semibold">{g.title}</span> <Badge tone={g.key === "duplicate" || g.key === "gone" ? "muted" : "danger"}>{g.items.length}</Badge>
                <span className="mt-0.5 block text-xs text-fg-muted">Fix: {g.fix}</span>
              </summary>
              <ul className="max-h-56 space-y-1.5 overflow-y-auto border-t border-line px-4 py-3 text-xs">
                {g.items.map((e, i) => (
                  <li key={i}>
                    <span className="break-all font-mono text-fg">{urls[e.row - 1] ?? `Line ${e.row}`}</span>
                    <span className="block text-fg-muted">Line {e.row}: {e.message}</span>
                  </li>
                ))}
              </ul>
            </details>
          ))}
          {run.failed + run.duplicates > run.errors.length && <p className="text-xs text-fg-muted">Only the first {run.errors.length} problems are kept per run.</p>}
        </div>
      )}
    </div>
  );
}
