"use client";

import { CheckCircle2, Loader2, Pencil, ShieldCheck, XCircle } from "lucide-react";
import { useState, useTransition } from "react";
import { buttonClass } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { checkRobotsAction, type RobotsReport } from "./actions";
import { DomainForm, type DomainValues } from "./domain-form";

export function EditDomainButton({ initial }: { initial: DomainValues }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonClass("ghost", "sm")}>
        <Pencil className="size-3.5" aria-hidden /> Edit
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title={`Edit ${initial.domain}`} className="max-w-2xl">
          <DomainForm initial={initial} onSaved={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

/** "Check robots.txt now": reads it again and shows what it means for our bot. */
export function RobotsButton({ domain }: { domain: string }) {
  const [pending, start] = useTransition();
  const [report, setReport] = useState<RobotsReport | null>(null);
  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            try {
              setReport(await checkRobotsAction(domain));
            } catch {
              toast.error("Could not check robots.txt. Reload the page and try again.");
            }
          })
        }
        className={buttonClass("secondary", "sm")}
      >
        {pending ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <ShieldCheck className="size-3.5" aria-hidden />} Check robots.txt now
      </button>
      <Dialog open={report !== null} onOpenChange={(o) => !o && setReport(null)}>
        {report && (
          <DialogContent title={`robots.txt of ${report.domain}`} description={report.detail} className="max-w-2xl">
            <RobotsResult r={report} />
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

function RobotsResult({ r }: { r: RobotsReport }) {
  const blockedAll = r.status === "unreachable";
  const ok = !blockedAll && r.rootAllowed && r.pages.blocked.length === 0;
  return (
    <div className="space-y-4 text-sm">
      <div className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 ${ok ? "border-best/30 bg-best-soft" : "border-danger/30 bg-danger-soft"}`}>
        {ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-best" aria-hidden /> : <XCircle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />}
        <div>
          <p className={`font-semibold ${ok ? "text-best" : "text-danger"}`}>
            {blockedAll
              ? "Blocked: nothing is crawled until robots.txt can be read"
              : r.pages.blocked.length
                ? `${r.pages.blocked.length} of ${r.pages.total} listed pages are blocked for our bot`
                : r.rootAllowed
                  ? "Allowed for our bot (PCdailydealsBot)"
                  : "The home page is blocked for our bot"}
          </p>
          <p className="mt-0.5 text-xs text-fg-muted">
            {r.status === "missing"
              ? "The shop has no robots.txt, so everything is allowed."
              : r.matchedAgent
                ? `Rules used: the “User-agent: ${r.matchedAgent}” group.`
                : r.status === "ok"
                  ? "No group names our bot or “*”, so everything is allowed."
                  : null}
            {r.pages.total > 0 && !r.pages.blocked.length && !blockedAll ? ` All ${r.pages.total} listed pages may be read.` : ""}
          </p>
        </div>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
        <dt className="text-fg-muted">Crawl-delay</dt>
        <dd>{r.crawlDelay ? `${r.crawlDelay} seconds (used when longer than the domain's own delay)` : "none"}</dd>
        <dt className="text-fg-muted">Checked</dt>
        <dd>{new Date(r.checkedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</dd>
      </dl>
      {r.pages.blocked.length > 0 && (
        <div>
          <p className="mb-1 font-medium">Blocked pages (remove them from the crawler)</p>
          <ul className="max-h-32 overflow-y-auto rounded-xl bg-muted p-3 font-mono text-xs">
            {r.pages.blocked.slice(0, 100).map((p) => <li key={p} className="break-all">{p}</li>)}
          </ul>
        </div>
      )}
      {r.raw !== null && (
        <div>
          <p className="mb-1 font-medium">The file</p>
          <pre className="max-h-72 overflow-auto rounded-xl bg-muted p-3 font-mono text-xs">{r.raw.slice(0, 20_000) || "(empty)"}</pre>
        </div>
      )}
    </div>
  );
}
