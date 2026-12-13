import Link from "next/link";
import { Play, Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { Notice, PageHeader } from "@/components/admin/page-header";
import { buttonClass } from "@/components/ui/button";
import { checkboxClass, inputClass, selectClass } from "@/components/ui/styles";
import type { SourceRun } from "@/generated/prisma/client";
import { flipkartCredentials } from "@/lib/env";
import { feedQueue } from "@/lib/feeds/queue";
import { parseFlipkartConfig, PC_CATEGORIES } from "@/lib/sources/flipkart/import";
import { deleteSourceAction, runNowAction } from "./actions";
import { linkFlipkartAction, saveFlipkartSettingsAction } from "./flipkart-actions";
import { FlipkartLinkForm } from "./flipkart-link-form";
import { AutoRefresh } from "./forms";
import { RunsTable } from "./runs-table";
import { SCHEDULES, scheduleLabel } from "./schedules";

type Props = {
  source: { id: string; name: string; config: unknown; schedule: string | null; enabled: boolean; shop: { name: string } | null; runs: SourceRun[]; _count: { offers: number } };
  stats: { matched: number; review: number };
  sp: Record<string, string | string[] | undefined>;
};

const label = (c: string) => c.replace(/_/g, " ").replace(/^./, (x) => x.toUpperCase());

/** Admin page of the Flipkart Affiliate API source. */
export function FlipkartPanel({ source, stats, sp }: Props) {
  const config = parseFlipkartConfig(source.config);
  const active = source.runs.some((r) => r.status === "QUEUED" || r.status === "RUNNING");
  const cats = [...new Set([...PC_CATEGORIES, ...config.categories])];
  return (
    <>
      <AutoRefresh active={active} />
      <PageHeader
        title={source.name}
        description={
          <>
            {source.shop?.name ?? "Flipkart"} · Flipkart Affiliate API · {config.mode === "products" ? "Your products" : `Categories: ${config.categories.join(", ")}`} ·{" "}
            {scheduleLabel(source.schedule)} · {source._count.offers.toLocaleString("en-IN")} offers ({stats.matched} on products, {stats.review} to review)
          </>
        }
        back={{ href: "/admin/sources", label: "Feeds & sources" }}
        actions={
          <form action={runNowAction.bind(null, source.id)}>
            <button type="submit" disabled={active || !flipkartCredentials} className={buttonClass("primary", "md")}>
              <Play className="size-4" aria-hidden /> {active ? "Run in progress…" : "Run now"}
            </button>
          </form>
        }
      />
      {sp.created && <Notice>Flipkart source added. Press “Run now”: it searches Flipkart for your products and puts the results in the Matching queue.</Notice>}
      {sp.run === "started" && <Notice>Run started{feedQueue() ? " by the worker" : ""}. This page updates by itself.</Notice>}
      {sp.run === "busy" && <Notice tone="error">A run of this source is already queued or running.</Notice>}
      {sp.saved === "flipkart" && <Notice>Settings saved. They apply from the next run.</Notice>}
      {sp.error === "schedule" && <Notice tone="error">The schedule must be 5 cron fields, e.g. 0 */6 * * *.</Notice>}
      {sp.error === "categories" && <Notice tone="error">Choose at least one category for “Whole categories”.</Notice>}
      {!flipkartCredentials && (
        <Notice tone="error">FK_AFFILIATE_ID and FK_AFFILIATE_TOKEN are not set in .env, so runs can&apos;t reach Flipkart.</Notice>
      )}

      <section className="mb-8 rounded-2xl border border-line bg-surface p-6 text-sm leading-6">
        <h2 className="mb-2 text-lg font-semibold">How it works</h2>
        <ol className="list-decimal space-y-1 pl-5">
          <li><strong>Run now</strong> searches Flipkart for each of your products that has no Flipkart price yet.</li>
          <li>
            The results go to the <Link href="/admin/matching" className="font-medium text-brand hover:underline">Matching queue</Link>: approve the
            right one (Flipkart&apos;s search also returns similar products). Clear matches are linked automatically.
          </li>
          <li>Every later run refreshes the price and stock of each linked product, exactly by its Flipkart ID.</li>
          <li>
            <strong>Search terms</strong> (Settings) find products you don&apos;t list yet, 10 per term. They appear in Matching queue →{" "}
            <Link href={`/admin/matching?tab=none&source=${source.id}`} className="font-medium text-brand hover:underline">No match</Link>, where{" "}
            <em>Create product</em> adds one to the site.
          </li>
        </ol>
        <p className="mt-2 text-fg-muted">
          Buy links use Flipkart&apos;s own link with your affiliate ID. A product that already has a hand-typed Flipkart price is left alone.
        </p>
      </section>

      <section aria-labelledby="link" className="mb-8 rounded-2xl border border-line bg-surface p-6">
        <h2 id="link" className="text-lg font-semibold">Link a product to its Flipkart page</h2>
        <p className="mb-4 mt-1 text-sm text-fg-muted">The quickest way when you know the page: choose the product, paste the Flipkart link, done.</p>
        <FlipkartLinkForm action={linkFlipkartAction.bind(null, source.id)} />
      </section>

      <RunsTable runs={source.runs} />

      <section aria-labelledby="settings" className="mt-8 rounded-2xl border border-line bg-surface p-6">
        <h2 id="settings" className="mb-5 text-lg font-semibold">Settings</h2>
        <form action={saveFlipkartSettingsAction.bind(null, source.id)} className="grid gap-6">
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">What to read</legend>
            <label className="flex items-start gap-2 text-sm">
              <input type="radio" name="mode" value="products" defaultChecked={config.mode === "products"} className="mt-1" />
              <span><strong>Your products</strong> (recommended): search for your products, refresh the linked ones.</span>
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input type="radio" name="mode" value="categories" defaultChecked={config.mode === "categories"} className="mt-1" />
              <span>
                <strong>Whole categories</strong>: every product of the categories below, 500 per page. Flipkart serves these feeds to few
                accounts; yours answered with an error on 13 Dec 2026.
              </span>
            </label>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Categories (for “Whole categories”)</legend>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {cats.map((c) => (
                <label key={c} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="categories" value={c} defaultChecked={config.categories.includes(c)} className={checkboxClass} />
                  {label(c)}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="grid gap-1 text-sm">
            <span className="font-medium">Search terms to find new products</span>
            <span className="text-xs text-fg-muted">
              One per line, e.g. “ryzen 7 processor”, “rtx 4060 graphics card”, “1tb nvme ssd”. Each brings up to 10 Flipkart products; at most 100 terms.
            </span>
            <textarea name="searchTerms" rows={6} defaultValue={config.searchTerms.join("\n")} className={`${inputClass} h-auto py-2 font-mono text-xs`} />
          </label>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="grid gap-1 text-sm">
              <span className="font-medium">Search results per product</span>
              <input name="searchResults" type="number" min={1} max={10} defaultValue={config.searchResults} className={inputClass} />
            </label>
            <label className="grid gap-1 text-sm">
              <span className="font-medium">Schedule</span>
              <select name="schedule" defaultValue={source.schedule ?? ""} className={selectClass}>
                {SCHEDULES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                {source.schedule && !SCHEDULES.some((s) => s.value === source.schedule) && <option value={source.schedule}>Cron: {source.schedule}</option>}
              </select>
              <span className="text-xs text-fg-muted">India time. Needs Redis and the worker.</span>
            </label>
            <label className="flex items-center gap-2 self-center text-sm">
              <input type="checkbox" name="enabled" defaultChecked={source.enabled} className={checkboxClass} /> Scheduled runs on
            </label>
          </div>
          <div>
            <button type="submit" className={buttonClass("secondary", "md")}>Save settings</button>
          </div>
        </form>
      </section>

      <section aria-labelledby="danger" className="mt-8 rounded-2xl border border-danger/30 p-6">
        <h2 id="danger" className="text-lg font-semibold">Delete source</h2>
        <p className="mt-1 text-sm text-fg-muted">Deletes the source, its {source._count.offers} Flipkart offers with their price history, and its run log. Products and the Flipkart shop stay.</p>
        <form action={deleteSourceAction.bind(null, source.id)} className="mt-3">
          <ConfirmButton message={`Delete “${source.name}” and its ${source._count.offers} offers?`} className={buttonClass("danger", "md")}>
            <Trash2 className="size-4" aria-hidden /> Delete source
          </ConfirmButton>
        </form>
      </section>
    </>
  );
}
