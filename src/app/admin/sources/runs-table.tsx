import Link from "next/link";
import { RelativeTime } from "@/components/ui/relative-time";
import type { SourceRun } from "@/generated/prisma/client";
import type { RowError } from "@/lib/feeds/normalize";
import { RunStatusBadge } from "./ui";

function duration(a: Date, b: Date | null) {
  if (!b) return "";
  const s = Math.max(0, Math.round((b.getTime() - a.getTime()) / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

type Run = Pick<SourceRun, "id" | "status" | "startedAt" | "finishedAt" | "message" | "rowsRead" | "created" | "updated" | "unchanged" | "duplicates" | "failed" | "vanished" | "errors">;

/** Run log of a feed or crawler source. */
export function RunsTable({ runs, kind }: { runs: Run[]; kind: "feed" | "crawler" }) {
  const crawler = kind === "crawler";
  return (
    <section aria-labelledby="runs-title" id="runs" className="rounded-2xl border border-line bg-surface p-6">
      <h2 id="runs-title" className="mb-4 text-lg font-semibold">{crawler ? "Runs" : "Imports"}</h2>
      {runs.length === 0 ? (
        <p className="text-sm text-fg-muted">{crawler ? "No runs yet." : "No imports yet."}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-fg-muted">
              <tr>
                {["Started", "Status", crawler ? "Pages" : "Rows", "New", "Updated", "Unchanged", "Duplicates", crawler ? "Problems" : "Errors", "Gone"].map((h, i) => (
                  <th key={h} scope="col" className={`py-2 pr-3 font-semibold ${i >= 2 ? "text-right" : ""}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {runs.map((r) => {
                const notes = (Array.isArray(r.errors) ? r.errors : []) as RowError[];
                const errors = notes.filter((e) => e.field !== "duplicate");
                const dupes = notes.filter((e) => e.field === "duplicate");
                return (
                  <tr key={r.id} className="align-top">
                    <td className="py-2 pr-3">
                      <RelativeTime iso={r.startedAt.toISOString()} />
                      <span className="block text-xs text-fg-muted">{duration(r.startedAt, r.finishedAt)}</span>
                      {r.status !== "QUEUED" && (
                        <Link href={`/admin/runs/${r.id}`} className="mt-1 block text-xs font-medium text-brand hover:underline">What changed →</Link>
                      )}
                    </td>
                    <td className="py-2 pr-3">
                      <RunStatusBadge status={r.status} />
                      {r.message && <p className="mt-1 max-w-sm text-xs text-fg-muted">{r.message}</p>}
                      {dupes.length > 0 && (
                        <details className="mt-1 max-w-md text-xs">
                          <summary className="cursor-pointer font-medium text-warn">
                            {r.duplicates} duplicate{r.duplicates === 1 ? "" : "s"} skipped{r.duplicates > dupes.length ? ` (first ${dupes.length})` : ""}
                          </summary>
                          <ul className="mt-1 max-h-60 space-y-0.5 overflow-y-auto">
                            {dupes.map((e, i) => (
                              <li key={i}>{crawler ? "#" : "Row "}{e.row}: {e.message}</li>
                            ))}
                          </ul>
                        </details>
                      )}
                      {errors.length > 0 && (
                        <details className="mt-1 max-w-md text-xs">
                          <summary className="cursor-pointer font-medium text-danger">
                            {r.failed} {crawler ? "page problem" : "row error"}{r.failed === 1 ? "" : "s"}{r.failed > errors.length ? ` (first ${errors.length})` : ""}
                          </summary>
                          <ul className="mt-1 max-h-60 space-y-0.5 overflow-y-auto">
                            {errors.map((e, i) => (
                              <li key={i}>
                                {crawler ? "#" : "Row "}{e.row}{e.field ? ` · ${e.field}` : ""}: {e.message}
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </td>
                    {[r.rowsRead, r.created, r.updated, r.unchanged, r.duplicates, r.failed, r.vanished].map((n, i) => (
                      <td key={i} className="py-2 pr-3 text-right tabular-nums">{n.toLocaleString("en-IN")}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-fg-muted">
        {crawler
          ? "#n = line of the URL list. “Duplicates” = pages the shop already has from another source, or links to a page already read. “Gone” = pages the shop removed (HTTP 404/410), now out of stock."
          : "“Duplicates” = rows skipped because the shop already has that product (same EAN or product URL, in this feed or another source). “Gone” = offers missing from the feed, now shown as out of stock."}
      </p>
    </section>
  );
}

