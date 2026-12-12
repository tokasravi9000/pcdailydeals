import { Ban, Trash2 } from "lucide-react";
import { ActButton } from "@/components/admin/act-button";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { Badge, Notice } from "@/components/admin/page-header";
import { buttonClass } from "@/components/ui/button";
import { RelativeTime } from "@/components/ui/relative-time";
import type { DomainPolicy } from "@/generated/prisma/client";
import { deleteDomainAction, disableDomainAction } from "./actions";
import { EditDomainButton, RobotsButton } from "./domain-actions";
import { DomainForm } from "./domain-form";
import { StepIntro } from "./steps";
import { HELP } from "./util";

export function DomainsTab({ domains, pagesPerDomain, notice }: { domains: DomainPolicy[]; pagesPerDomain: Map<string, number>; notice?: string }) {
  const unknown = [...pagesPerDomain.keys()].filter((h) => !domains.some((d) => d.domain === h));
  return (
    <>
      <StepIntro help={HELP.domains}>
        Once per shop: allow its domain after checking the shop&apos;s terms of use. Only allowed domains are visited, and robots.txt is always obeyed.
      </StepIntro>
      {notice && <Notice>{notice}</Notice>}

      <section aria-labelledby="add-domain" className="rounded-2xl border border-line bg-surface p-6">
        <h2 id="add-domain" className="mb-5 text-lg font-semibold">Add a domain</h2>
        <DomainForm />
      </section>

      <section aria-labelledby="domains" className="mt-8">
        <h2 id="domains" className="mb-3 text-lg font-semibold">Allowed domains</h2>
        {unknown.length > 0 && (
          <Notice tone="error">Crawlers list pages on domains that are not here, so those pages are skipped: {unknown.join(", ")}.</Notice>
        )}
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full min-w-[880px] text-sm">
            <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-fg-muted">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Domain</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">Delay</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">Pages / run</th>
                <th scope="col" className="px-4 py-3 font-semibold">Crawling</th>
                <th scope="col" className="px-4 py-3 font-semibold">robots.txt</th>
                <th scope="col" className="px-4 py-3 font-semibold">Last checked</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {domains.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-fg-muted">No domains yet. Add the first one above.</td>
                </tr>
              )}
              {domains.map((d) => (
                <tr key={d.domain} className="align-middle hover:bg-muted/40">
                  <td className="px-4 py-3">
                    <span className="font-mono font-semibold">{d.domain}</span>
                    <span className="block text-xs text-fg-muted">
                      {pagesPerDomain.get(d.domain) ?? 0} pages listed{d.notes ? ` · ${d.notes.slice(0, 60)}${d.notes.length > 60 ? "…" : ""}` : ""}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{Math.round(d.crawlDelayMs / 1000)} s</td>
                  <td className="px-4 py-3 text-right tabular-nums">{d.maxPagesPerRun}</td>
                  <td className="px-4 py-3">{d.crawlAllowed ? <Badge tone="best">On</Badge> : <Badge tone="warn">Off</Badge>}</td>
                  <td className="px-4 py-3 text-fg-muted">
                    {d.robotsFetchedAt === null ? "Not read yet" : d.robotsTxt === "" ? "None (all allowed)" : "Read"}
                  </td>
                  <td className="px-4 py-3 text-fg-muted">{d.robotsFetchedAt ? <RelativeTime iso={d.robotsFetchedAt.toISOString()} /> : "—"}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <RobotsButton domain={d.domain} />
                      <EditDomainButton
                        initial={{ domain: d.domain, crawlAllowed: d.crawlAllowed, delaySec: Math.round(d.crawlDelayMs / 1000), maxPages: d.maxPagesPerRun, notes: d.notes ?? "" }}
                      />
                      {d.crawlAllowed && (
                        <ActButton action={disableDomainAction.bind(null, d.domain)} confirm={`Stop crawling ${d.domain}? Its pages are skipped until you allow it again.`} className={buttonClass("ghost", "sm")}>
                          <Ban className="size-3.5" aria-hidden /> Disable
                        </ActButton>
                      )}
                      <form action={deleteDomainAction.bind(null, d.domain)}>
                        <ConfirmButton message={`Delete ${d.domain}? Crawlers stop visiting it.`} className={buttonClass("ghost", "sm", "text-danger hover:text-danger")}>
                          <Trash2 className="size-3.5" aria-hidden /> Delete
                        </ConfirmButton>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
