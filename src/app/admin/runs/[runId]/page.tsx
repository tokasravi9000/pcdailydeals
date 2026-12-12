import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowDownRight, ArrowUpRight, ExternalLink } from "lucide-react";
import { AutoRefresh } from "../../sources/forms";
import { Badge, PageHeader } from "@/components/admin/page-header";
import { RelativeTime } from "@/components/ui/relative-time";
import type { StockStatus } from "@/generated/prisma/client";
import { requireAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { loadRunChanges, type ChangeKind, type OfferChange, type Snapshot } from "@/lib/feeds/run-changes";
import { formatINR } from "@/lib/money";
import { RunStatusBadge } from "../../sources/ui";

export const metadata: Metadata = { title: "What changed" };
export const instant = false;

const KINDS: { kind: ChangeKind; label: string; help: string; tone: "best" | "danger" | "warn" | "brand" | "muted" }[] = [
  { kind: "drop", label: "Price drops", help: "Price + shipping went down.", tone: "best" },
  { kind: "rise", label: "Price rises", help: "Price + shipping went up.", tone: "danger" },
  { kind: "out", label: "Now out of stock", help: "Sold out, or the shop removed the page.", tone: "warn" },
  { kind: "back", label: "Back in stock", help: "Was out of stock before this run.", tone: "best" },
  { kind: "stock", label: "Stock changed", help: "E.g. in stock → low stock or pre-order; same price.", tone: "brand" },
  { kind: "shipping", label: "Shipping changed", help: "Shipping shown differently; same total.", tone: "muted" },
  { kind: "new", label: "New offers", help: "Pages / rows seen for the first time.", tone: "brand" },
];
const KIND = Object.fromEntries(KINDS.map((k) => [k.kind, k])) as Record<ChangeKind, (typeof KINDS)[number]>;

const STOCK: Record<StockStatus, string> = {
  IN_STOCK: "In stock", LOW_STOCK: "Low stock", OUT_OF_STOCK: "Out of stock", PREORDER: "Pre-order", UNKNOWN: "Stock unknown",
};

function duration(a: Date, b: Date | null) {
  if (!b) return "still running";
  const s = Math.max(0, Math.round((b.getTime() - a.getTime()) / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

export default async function RunChangesPage({ params, searchParams }: PageProps<"/admin/runs/[runId]">) {
  await requireAdmin();
  const [{ runId }, sp] = await Promise.all([params, searchParams]);
  const run = await db.sourceRun.findUnique({
    where: { id: runId },
    include: { source: { select: { id: true, name: true, type: true, shop: { select: { name: true } } } } },
  });
  if (!run) notFound();
  const crawler = run.source.type === "CRAWLER";
  const back = crawler
    ? { href: `/admin/crawler?tab=runs&crawler=${run.source.id}`, label: "Crawler runs" }
    : { href: `/admin/sources/${run.source.id}#runs`, label: run.source.name };
  const active = run.status === "QUEUED" || run.status === "RUNNING";

  const data = await loadRunChanges(run);
  const show = typeof sp.show === "string" && sp.show in KIND ? (sp.show as ChangeKind) : null;
  const list = show ? data.changes.filter((c) => c.kind === show) : data.changes;
  const base = `/admin/runs/${run.id}`;

  return (
    <>
      <AutoRefresh active={active} />
      <PageHeader
        title={<>What changed <span className="font-normal text-fg-muted">· {run.source.name}</span></>}
        description={
          <>
            {run.source.shop?.name ?? "Several shops"} · started <RelativeTime iso={run.startedAt.toISOString()} /> · {duration(run.startedAt, run.finishedAt)} ·{" "}
            {run.rowsRead.toLocaleString("en-IN")} {crawler ? "page" : "row"}{run.rowsRead === 1 ? "" : "s"} read
          </>
        }
        back={back}
        actions={<RunStatusBadge status={run.status} />}
      />

      {active && <p className="mb-6 rounded-xl border border-brand/30 bg-brand-soft/40 px-4 py-3 text-sm">This run is still going. The list grows as {crawler ? "pages" : "rows"} are read and refreshes by itself.</p>}

      {/* Summary: one tile per kind of change, each filters the list. */}
      <nav aria-label="Filter changes" className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
        <Tile href={base} active={!show} label="All changes" n={data.changes.length} help="Everything below." />
        {KINDS.map((k) => (
          <Tile key={k.kind} href={`${base}?show=${k.kind}`} active={show === k.kind} label={k.label} n={data.counts[k.kind]} help={k.help} />
        ))}
      </nav>

      <p className="mt-4 text-sm text-fg-muted">
        <strong className="font-medium text-fg">{run.unchanged.toLocaleString("en-IN")} unchanged</strong> (same price, stock and details as last time)
        {data.detailsOnly > 0 && (
          <>
            {" · "}
            <strong className="font-medium text-fg">{data.detailsOnly.toLocaleString("en-IN")} updated with other details only</strong> (name, EAN, part number, image…; price and stock the same, so not listed)
          </>
        )}
        {run.failed > 0 && <> · <strong className="font-medium text-danger">{run.failed.toLocaleString("en-IN")} with problems</strong> (see the run&apos;s details)</>}.
      </p>

      <section aria-label="Changed offers" className="mt-6 rounded-2xl border border-line bg-surface">
        {list.length === 0 ? (
          <p className="p-6 text-sm text-fg-muted">
            {data.changes.length === 0
              ? active
                ? "Nothing changed yet."
                : "This run changed no price, shipping or stock. Everything it read was the same as before (or only other details changed)."
              : "Nothing of this kind in this run."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-fg-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Product</th>
                  <th scope="col" className="py-3 pr-4 font-semibold">Change</th>
                  <th scope="col" className="py-3 pr-4 text-right font-semibold">Before</th>
                  <th scope="col" className="py-3 pr-4 text-right font-semibold">After</th>
                  <th scope="col" className="py-3 pr-4 text-right font-semibold">Difference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {list.map((c) => <ChangeRow key={c.offerId} c={c} />)}
              </tbody>
            </table>
          </div>
        )}
        {data.truncated && <p className="border-t border-line px-4 py-3 text-xs text-fg-muted">Only the first 3,000 changes of this run are shown.</p>}
      </section>
      <p className="mt-3 text-xs text-fg-muted">
        Prices are what a shopper pays: price + shipping (GST included). “Before” is the offer&apos;s last known state before this run.
      </p>
    </>
  );
}

function Tile({ href, active, label, n, help }: { href: string; active: boolean; label: string; n: number; help: string }) {
  return (
    <Link
      href={href}
      title={help}
      aria-current={active ? "true" : undefined}
      className={`rounded-xl border px-3 py-2.5 transition-colors ${active ? "border-brand bg-brand-soft" : "border-line bg-surface hover:border-brand/50"} ${n === 0 && !active ? "opacity-60" : ""}`}
    >
      <span className="block text-xs text-fg-muted">{label}</span>
      <span className="text-xl font-semibold tabular-nums">{n.toLocaleString("en-IN")}</span>
    </Link>
  );
}

function State({ s }: { s: Snapshot | null }) {
  if (!s) return <span className="text-fg-muted">—</span>;
  return (
    <>
      <span className="font-semibold tabular-nums">{formatINR(s.total)}</span>
      <span className="block text-xs text-fg-muted">
        {s.shipping === null ? "shipping: shop default" : s.shipping === 0 ? "free shipping" : `incl. ${formatINR(s.shipping)} shipping`} · {STOCK[s.stock]}
      </span>
    </>
  );
}

function ChangeRow({ c }: { c: OfferChange }) {
  const k = KIND[c.kind];
  const diff = c.before ? c.after.total - c.before.total : 0;
  const pct = c.before && c.before.total ? (diff / c.before.total) * 100 : 0;
  return (
    <tr className="align-top">
      <td className="max-w-md px-4 py-3">
        {c.product ? (
          <Link href={`/admin/products/${c.product.id}`} className="font-medium hover:text-brand hover:underline">{c.product.name}</Link>
        ) : (
          <span className="font-medium">{c.title}</span>
        )}
        <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted">
          {c.product ? (
            <Link href={c.product.path} target="_blank" className="inline-flex items-center gap-1 hover:text-fg">On our site <ExternalLink className="size-3" aria-hidden /></Link>
          ) : c.matchStatus === "REJECTED" ? (
            <Badge tone="danger">Match rejected</Badge>
          ) : (
            <Link href="/admin/matching" className="hover:underline"><Badge tone="warn">Not matched to a product yet</Badge></Link>
          )}
          <a href={c.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-fg">Shop page <ExternalLink className="size-3" aria-hidden /></a>
        </span>
      </td>
      <td className="py-3 pr-4"><Badge tone={k.tone}>{k.label.replace(/s$/, "")}</Badge></td>
      <td className="py-3 pr-4 text-right"><State s={c.before} /></td>
      <td className="py-3 pr-4 text-right"><State s={c.after} /></td>
      <td className="py-3 pr-4 text-right tabular-nums">
        {c.before && diff !== 0 ? (
          <span className={`inline-flex items-center gap-0.5 font-semibold ${diff < 0 ? "text-best" : "text-danger"}`}>
            {diff < 0 ? <ArrowDownRight className="size-4" aria-hidden /> : <ArrowUpRight className="size-4" aria-hidden />}
            {diff < 0 ? "−" : "+"}{formatINR(Math.abs(diff))}
            <span className="ml-1 text-xs font-normal">({pct > 0 ? "+" : ""}{pct.toFixed(1)}%)</span>
          </span>
        ) : (
          <span className="text-fg-muted">—</span>
        )}
      </td>
    </tr>
  );
}
