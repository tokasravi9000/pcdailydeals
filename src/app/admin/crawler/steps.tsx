"use client";

import clsx from "clsx";
import { Check, ChevronRight, CircleHelp } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Fragment } from "react";
import { Tabs as T } from "radix-ui";
import { isTab, TABS, type CrawlerTab } from "./util";

const LABELS: Record<CrawlerTab, string> = { domains: "Allow domain", runs: "Run & results" };

/** Opens a step: updates ?tab= without a server round trip; back/forward and reload keep the step. */
export function goToStep(tab: CrawlerTab, extra?: Record<string, string>) {
  const params = new URLSearchParams(window.location.search);
  params.set("tab", tab);
  // One-off notices (?deleted=1, ?run=started …) belong to the step they were shown on.
  for (const k of ["deleted", "domain", "run"]) params.delete(k);
  for (const [k, v] of Object.entries(extra ?? {})) params.set(k, v);
  window.history.pushState(null, "", `?${params}`);
  window.scrollTo({ top: 0 });
}

/** Link-styled button that opens another step. */
export function StepLink({ tab, className, children }: { tab: CrawlerTab; className?: string; children: React.ReactNode }) {
  return (
    <button type="button" onClick={() => goToStep(tab)} className={className}>
      {children}
    </button>
  );
}

/** One-line explanation at the top of a step, with "?" to the matching part of the guide. */
export function StepIntro({ help, children }: { help: string; children: React.ReactNode }) {
  return (
    <div className="mb-6 flex items-start gap-2 text-sm text-fg-muted">
      <p className="min-w-0 flex-1">{children}</p>
      <Link href={help} className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-brand hover:bg-brand-soft" title="Open this step in Help → Crawler guide">
        <CircleHelp className="size-4" aria-hidden /> Help
      </Link>
    </div>
  );
}

export function CrawlerSteps({ initial, done, panels }: { initial: CrawlerTab; done: Record<CrawlerTab, boolean>; panels: Record<CrawlerTab, React.ReactNode> }) {
  const sp = useSearchParams();
  const fromUrl = sp.get("tab");
  const tab = isTab(fromUrl) ? fromUrl : initial;

  return (
    <T.Root value={tab} onValueChange={(v) => isTab(v) && goToStep(v)} activationMode="manual">
      <T.List aria-label="Crawler setup steps" className="-mx-4 mb-8 flex items-center gap-1 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        {TABS.map((t, i) => (
          <Fragment key={t}>
            {i > 0 && <ChevronRight className="size-4 shrink-0 text-fg-muted/60" aria-hidden />}
            <T.Trigger
              value={t}
              className={clsx(
                "group flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40",
                "data-[state=active]:border-brand data-[state=active]:bg-brand-soft data-[state=active]:text-brand-strong",
                "data-[state=inactive]:border-line data-[state=inactive]:bg-surface data-[state=inactive]:text-fg hover:data-[state=inactive]:bg-muted",
              )}
            >
              <span
                className={clsx(
                  "grid size-6 place-items-center rounded-full text-xs font-bold",
                  done[t] ? "bg-best text-white" : "bg-muted text-fg-muted group-data-[state=active]:bg-brand group-data-[state=active]:text-white",
                )}
                aria-hidden
              >
                {done[t] ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
              </span>
              {i + 1}. {LABELS[t]}
              {done[t] && <span className="sr-only">(done)</span>}
            </T.Trigger>
          </Fragment>
        ))}
      </T.List>
      {TABS.map((t) => (
        <T.Content key={t} value={t} className="focus-visible:outline-none">
          {panels[t]}
        </T.Content>
      ))}
    </T.Root>
  );
}
