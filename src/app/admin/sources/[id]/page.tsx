import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Play, RefreshCw, Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { Notice, PageHeader } from "@/components/admin/page-header";
import { buttonClass } from "@/components/ui/button";
import { selectClass } from "@/components/ui/styles";
import { flattenTree, getAdminCategories } from "@/lib/admin/categories";
import { requireAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { parseCategoryMapping, parseFeedConfig, parseMapping } from "@/lib/feeds/config";
import { SKIP_CATEGORY } from "@/lib/feeds/fields";
import { previewFeed } from "@/lib/feeds/preview";
import { feedQueue } from "@/lib/feeds/queue";
import { deleteSourceAction, runNowAction, saveCategoryMappingAction } from "../actions";
import { AutoRefresh, MappingEditor, SourceForm } from "../forms";
import { shopOptions } from "../shops";
import { scheduleLabel } from "../ui";
import { RunsTable } from "../runs-table";
import { flipkartKeyStatus } from "@/lib/sources/flipkart/credentials";
import { FlipkartPanel } from "../flipkart-panel";
import { FLIPKART_ADAPTER } from "@/lib/sources/flipkart/import";

export const metadata: Metadata = { title: "Feed source" };
export const instant = false;

type Source = NonNullable<Awaited<ReturnType<typeof loadSource>>>;

const loadSource = (id: string) =>
  db.source.findUnique({
    where: { id },
    include: {
      shop: { select: { name: true } },
      runs: { orderBy: { startedAt: "desc" }, take: 15 },
      _count: { select: { offers: true } },
    },
  });

export default async function SourcePage({ params, searchParams }: PageProps<"/admin/sources/[id]">) {
  await requireAdmin();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const source = await loadSource(id);
  if (!source) notFound();
  if (source.adapter === FLIPKART_ADAPTER) {
    const g = await db.offer.groupBy({ by: ["matchStatus"], where: { sourceId: id }, _count: true });
    const n = (...st: string[]) => g.filter((x) => st.includes(x.matchStatus)).reduce((a, x) => a + x._count, 0);
    return <FlipkartPanel source={source} stats={{ matched: n("AUTO_MATCHED", "APPROVED"), review: n("PENDING_REVIEW") }} sp={sp} keys={await flipkartKeyStatus()} />;
  }
  const isSeed = source.adapter === "seed" || source.adapter === "manual";
  const config = parseFeedConfig(source.config);
  const active = source.runs.some((r) => r.status === "QUEUED" || r.status === "RUNNING");
  const [shops, offerStats, siblings] = await Promise.all([
    shopOptions(),
    db.offer.groupBy({ by: ["matchStatus"], where: { sourceId: id }, _count: true }),
    source.shopId
      ? db.source.findMany({ where: { shopId: source.shopId, id: { not: id } }, select: { id: true, name: true } })
      : Promise.resolve([]),
  ]);
  const matched = offerStats.filter((s) => s.matchStatus === "AUTO_MATCHED" || s.matchStatus === "APPROVED").reduce((n, s) => n + s._count, 0);
  const autoPreview = Boolean(config.file) || sp.preview === "1";

  return (
    <>
      <AutoRefresh active={active} />
      <PageHeader
        title={source.name}
        description={
          <>
            {source.shop?.name ?? "Several shops"} · {config.format.toUpperCase()} · {scheduleLabel(source.schedule)} ·{" "}
            {source._count.offers.toLocaleString("en-IN")} offers ({matched.toLocaleString("en-IN")} matched to products)
          </>
        }
        back={{ href: "/admin/sources", label: "Feeds & sources" }}
        actions={
          !isSeed && (
            <form action={runNowAction.bind(null, source.id)}>
              <button type="submit" disabled={active} className={buttonClass("primary", "md")}>
                <Play className="size-4" aria-hidden /> {active ? "Import running…" : "Run now"}
              </button>
            </form>
          )
        }
      />
      {sp.created && <Notice>Source created. Check the preview and the field mapping below, then press “Run now”.</Notice>}
      {sp.run === "started" && <Notice>Import started{feedQueue() ? " by the worker" : ""}. This page updates by itself.</Notice>}
      {sp.run === "busy" && <Notice tone="error">An import of this source is already queued or running.</Notice>}
      {sp.saved === "categories" && <Notice>Category mapping saved. It applies from the next import.</Notice>}
      {!isSeed && siblings.length > 0 && (
        <p className="mb-6 rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn">
          {source.shop?.name} also gets offers from{" "}
          {siblings.map((x, i) => (
            <span key={x.id}>
              {i > 0 && ", "}
              <Link href={`/admin/sources/${x.id}`} className="font-semibold underline">{x.name}</Link>
            </span>
          ))}
          . Products that source already lists (same EAN or URL) are skipped here as duplicates. To switch feeds, delete the old source.
        </p>
      )}

      {isSeed ? (
        <p className="rounded-2xl border border-line bg-surface p-6 text-sm text-fg-muted">
          {source.adapter === "manual" ? (
            <>This source holds offers typed in on product pages (Products → Offers tab). It has no feed and can&apos;t be run.</>
          ) : (
            <>This source holds the simulated demo offers from <code className="font-mono">npm run db:seed</code>. It has no feed and can&apos;t be run.</>
          )}
        </p>
      ) : (
        <>
          <RunsTable runs={source.runs} />

          <section aria-labelledby="mapping" className="mt-8 rounded-2xl border border-line bg-surface p-6">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="mapping" className="text-lg font-semibold">Preview &amp; field mapping</h2>
                <p className="mt-1 text-sm text-fg-muted">Which feed column fills which field. The table below shows the result live.</p>
              </div>
              <Link href={`/admin/sources/${id}?preview=1#mapping`} className={buttonClass("secondary", "sm")} prefetch={false}>
                <RefreshCw className="size-4" aria-hidden /> {autoPreview ? "Reload preview" : "Load preview"}
              </Link>
            </div>
            {autoPreview ? (
              <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" aria-label="Reading the feed…" />}>
                <PreviewAndMapping source={source} />
              </Suspense>
            ) : (
              <>
                <p className="mb-4 rounded-xl bg-muted/60 px-4 py-3 text-sm text-fg-muted">
                  This feed is downloaded from a URL, so the preview loads only on request.
                </p>
                <MappingEditor sourceId={source.id} mapping={parseMapping(source.fieldMapping)} columns={[]} rows={[]} priceUnit={config.priceUnit} />
              </>
            )}
          </section>
        </>
      )}

      <section aria-labelledby="settings" className="mt-8 rounded-2xl border border-line bg-surface p-6">
        <h2 id="settings" className="mb-5 text-lg font-semibold">Settings</h2>
        <SourceForm
          shops={shops}
          redis={Boolean(feedQueue())}
          initialValues={{
            id: source.id, name: source.name, shopId: source.shopId ?? "", format: config.format, preset: config.preset ?? "",
            delimiter: config.delimiter, itemPath: config.itemPath, priceUnit: config.priceUnit,
            inputMode: config.url ? "url" : "file", url: config.url ?? "", fileName: config.fileName,
            schedule: source.schedule ?? "", enabled: source.enabled,
          }}
        />
      </section>

      <section aria-labelledby="danger" className="mt-8 rounded-2xl border border-danger/30 p-6">
        <h2 id="danger" className="text-lg font-semibold">Delete source</h2>
        <p className="mt-1 text-sm text-fg-muted">Deletes the source, its {source._count.offers} offers with their price history, and its run log. Products stay.</p>
        <form action={deleteSourceAction.bind(null, source.id)} className="mt-3">
          <ConfirmButton message={`Delete “${source.name}” and its ${source._count.offers} offers?`} className={buttonClass("danger", "md")}>
            <Trash2 className="size-4" aria-hidden /> Delete source
          </ConfirmButton>
        </form>
      </section>
    </>
  );
}

async function PreviewAndMapping({ source }: { source: Source }) {
  const config = parseFeedConfig(source.config);
  const [preview, cats] = await Promise.all([previewFeed(source), getAdminCategories()]);
  const mapping = parseMapping(source.fieldMapping);
  const categoryMapping = parseCategoryMapping(source.categoryMapping);

  const feedCats = [...preview.categories];
  for (const name of Object.keys(categoryMapping)) if (!feedCats.some((c) => c.name === name)) feedCats.push({ name, count: 0 });
  const targets = flattenTree(cats)
    .filter(({ depth }) => depth > 1)
    .map(({ c, depth }) => ({ value: c.slug, label: `${depth > 2 ? "   └ " : ""}${c.name}` }));

  return (
    <>
      {preview.error ? (
        <p role="alert" className="mb-4 rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm font-medium text-danger">{preview.error}</p>
      ) : (
        <p className="mb-4 text-xs text-fg-muted">
          Read {preview.scanned.toLocaleString("en-IN")}{preview.complete ? "" : "+"} rows, {preview.columns.length} columns.
        </p>
      )}
      <MappingEditor sourceId={source.id} mapping={mapping} columns={preview.columns} rows={preview.rows} priceUnit={config.priceUnit} />

      <div id="categories" className="mt-10 border-t border-line pt-6">
        <h3 className="text-base font-semibold">Category mapping</h3>
        <p className="mt-1 text-sm text-fg-muted">
          Tells the matcher where a feed category belongs, or drops it (“Don&apos;t import”) — e.g. gift cards or accessories you don&apos;t list.
          {!mapping.category && " Map the Shop category field above first."}
        </p>
        {feedCats.length > 0 && (
          <form action={saveCategoryMappingAction.bind(null, source.id)} className="mt-4">
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full min-w-[560px] text-sm">
                <thead className="bg-muted/60 text-left text-xs uppercase tracking-wide text-fg-muted">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-semibold">Feed category</th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">Rows</th>
                    <th scope="col" className="w-72 px-3 py-2 font-semibold">Our category</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {feedCats.map((c, i) => (
                    <tr key={c.name}>
                      <td className="px-3 py-1.5">
                        <label htmlFor={`target-${i}`}>{c.name}</label>
                        <input type="hidden" name={`feedcat:${i}`} value={c.name} />
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-fg-muted">{c.count || "—"}</td>
                      <td className="px-3 py-1.5">
                        <select id={`target-${i}`} name={`target:${i}`} defaultValue={categoryMapping[c.name] ?? ""} className={`${selectClass} h-9`}>
                          <option value="">— Let the matcher decide —</option>
                          <option value={SKIP_CATEGORY}>✕ Don&apos;t import</option>
                          {targets.map((t) => (
                            <option key={t.value} value={t.value}>{t.label}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button type="submit" className={buttonClass("secondary", "md", "mt-4")}>Save category mapping</button>
          </form>
        )}
      </div>
    </>
  );
}
