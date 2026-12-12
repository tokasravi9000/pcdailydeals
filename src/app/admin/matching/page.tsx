import type { Metadata } from "next";
import Link from "next/link";
import { Check, ExternalLink, GitMerge, ImageOff, PackagePlus, Play, RotateCcw, Search, Undo2, X } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { ActButton } from "@/components/admin/act-button";
import { Badge, Notice, PageHeader } from "@/components/admin/page-header";
import { cleanParams, one, Pager } from "@/components/admin/pager";
import { buttonClass } from "@/components/ui/button";
import { RelativeTime } from "@/components/ui/relative-time";
import { inputClass, selectClass } from "@/components/ui/styles";
import { requireStaff } from "@/lib/auth/session";
import { productPath, withQuery } from "@/lib/catalog/paths";
import { db } from "@/lib/db";
import type { Reason } from "@/lib/matching/score";
import { getThresholds } from "@/lib/matching/settings";
import { formatINR } from "@/lib/money";
import { ProductStatusBadge } from "../products/_components/status-badge";
import { approveAction, dismissAction, ignoreAction, requeueAction, runMatcherAction } from "./actions";
import { AssignPicker } from "./_components/assign-picker";
import { BulkApproveButton, BulkApproveForm, ThresholdsForm } from "./_components/forms";

export const metadata: Metadata = { title: "Matching queue" };
export const instant = false;

const PER_PAGE = 20;
const TABS = {
  review: { label: "Needs review", where: { matchStatus: "PENDING_REVIEW" } },
  none: { label: "No match", where: { matchStatus: "UNMATCHED", productId: null } },
  auto: { label: "Auto-matched by title", where: { matchStatus: "AUTO_MATCHED", matchMethod: { in: ["TITLE", "MPN"] } } },
  ignored: { label: "Ignored", where: { matchStatus: "REJECTED" } },
} satisfies Record<string, { label: string; where: Prisma.OfferWhereInput }>;
type Tab = keyof typeof TABS;

const pct = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `${Math.round(n * 100)} %`);

export default async function MatchingPage({ searchParams }: PageProps<"/admin/matching">) {
  const user = await requireStaff();
  const sp = await searchParams;
  const tab: Tab = one(sp.tab) in TABS ? (one(sp.tab) as Tab) : "review";
  const q = one(sp.q).trim().slice(0, 100);
  const source = one(sp.source);
  const page = Math.max(1, Number.parseInt(one(sp.page), 10) || 1);

  const tokens = q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  const filters: Prisma.OfferWhereInput = {
    sourceId: source || undefined,
    AND: tokens.map((t) => ({
      OR: [
        { title: { contains: t, mode: "insensitive" as const } },
        { ean: { contains: t } },
        { mpn: { contains: t, mode: "insensitive" as const } },
        { externalId: { contains: t, mode: "insensitive" as const } },
      ],
    })),
  };
  const where: Prisma.OfferWhereInput = { AND: [TABS[tab].where, filters] };

  const [counts, total, offers, sources, thresholds] = await Promise.all([
    Promise.all((Object.keys(TABS) as Tab[]).map(async (k) => [k, await db.offer.count({ where: { AND: [TABS[k].where, filters] } })] as const)),
    db.offer.count({ where }),
    db.offer.findMany({
      where,
      // Review: closest calls first. Auto: least certain first. Others: newest first.
      orderBy: tab === "review" ? [{ matchConfidence: { sort: "desc", nulls: "last" } }, { id: "asc" }] : tab === "auto" ? [{ matchConfidence: "asc" }, { id: "asc" }] : [{ firstSeenAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      select: {
        id: true, title: true, brandRaw: true, ean: true, mpn: true, categoryRaw: true, url: true, price: true, total: true, stock: true,
        externalId: true, firstSeenAt: true, matchConfidence: true, matchMethod: true, matchedAt: true,
        shop: { select: { name: true } },
        source: { select: { id: true, name: true } },
        product: { select: { id: true, name: true, slug: true, status: true, imageUrl: true, category: { select: { slug: true, name: true } } } },
        candidates: {
          orderBy: { score: "desc" },
          select: {
            score: true, reasons: true,
            product: { select: { id: true, name: true, slug: true, status: true, imageUrl: true, lowestTotal: true, brand: { select: { name: true } }, category: { select: { slug: true, name: true } } } },
          },
        },
      },
    }),
    db.source.findMany({ where: { offers: { some: {} } }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    getThresholds(),
  ]);
  const count = Object.fromEntries(counts) as Record<Tab, number>;
  const params = { tab: tab === "review" ? "" : tab, q, source };
  const href = (over: Record<string, string>) => withQuery("/admin/matching", cleanParams({ ...params, ...over }));

  const list = (
    <ul className="space-y-4">
      {offers.length === 0 && (
        <li className="rounded-2xl border border-line bg-surface px-6 py-12 text-center text-sm text-fg-muted">
          {q || source ? "No offers match these filters." : tab === "review" ? "Nothing waits for review. 🎉" : "Nothing here."}
        </li>
      )}
      {offers.map((o) => {
        const best = o.candidates[0];
        return (
          <li key={o.id} className="rounded-2xl border border-line bg-surface">
            <div className="flex gap-3 border-b border-line p-4">
              {tab === "review" && best && (
                <div className="pt-1">
                  <label className="sr-only" htmlFor={`pick-${o.id}`}>Approve the best suggestion for {o.title}</label>
                  <input id={`pick-${o.id}`} type="checkbox" name="pick" value={`${o.id}:${best.product.id}`} className="size-4 accent-[var(--brand)]" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h2 className="min-w-0 text-base font-semibold leading-snug">
                    {o.title}
                    <a href={o.url} target="_blank" rel="noopener noreferrer nofollow" className="ml-1.5 inline-flex align-middle text-fg-muted hover:text-brand" aria-label={`Open at ${o.shop.name} (new tab)`}>
                      <ExternalLink className="size-3.5" aria-hidden />
                    </a>
                  </h2>
                  <span className="shrink-0 text-base font-bold tabular-nums">{formatINR(o.price)}</span>
                </div>
                <dl className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-muted">
                  <div><dt className="inline">Shop: </dt><dd className="inline font-medium text-fg">{o.shop.name}</dd></div>
                  <div><dt className="inline">Feed: </dt><dd className="inline"><Link href={`/admin/sources/${o.source.id}`} className="hover:text-brand">{o.source.name}</Link></dd></div>
                  {o.brandRaw && <div><dt className="inline">Brand: </dt><dd className="inline">{o.brandRaw}</dd></div>}
                  {o.ean && <div><dt className="inline">EAN: </dt><dd className="inline font-mono">{o.ean}</dd></div>}
                  {o.mpn && <div><dt className="inline">MPN: </dt><dd className="inline font-mono">{o.mpn}</dd></div>}
                  {o.categoryRaw && <div><dt className="inline">Feed category: </dt><dd className="inline">{o.categoryRaw}</dd></div>}
                  <div><dt className="inline">First seen: </dt><dd className="inline"><RelativeTime iso={o.firstSeenAt.toISOString()} /></dd></div>
                </dl>
              </div>
            </div>

            {tab === "auto" && o.product && (
              <div className="flex flex-wrap items-center gap-3 p-4">
                <ProductThumb src={o.product.imageUrl} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-fg-muted">Matched to · {o.matchMethod === "MPN" ? "MPN in title" : "title"} · {pct(o.matchConfidence)}{o.matchedAt && <> · <RelativeTime iso={o.matchedAt.toISOString()} /></>}</p>
                  <Link href={`/admin/products/${o.product.id}/edit`} className="font-medium hover:text-brand">{o.product.name}</Link>
                  <span className="ml-2 text-xs text-fg-muted">{o.product.category.name}</span>
                </div>
                <ActButton action={approveAction.bind(null, o.id, o.product.id)} className={buttonClass("secondary", "sm")}>
                  <Check className="size-4" aria-hidden /> Looks right
                </ActButton>
                <ActButton action={requeueAction.bind(null, o.id, true)} className={buttonClass("ghost", "sm", "text-danger")}>
                  <Undo2 className="size-4" aria-hidden /> Wrong match
                </ActButton>
              </div>
            )}

            {(tab === "review" || tab === "none") && (
              <div className="p-4">
                {o.candidates.length > 0 ? (
                  <>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-fg-muted">{tab === "none" ? "Closest products (below the review score)" : "Suggestions"}</p>
                    <ul className="divide-y divide-line rounded-xl border border-line">
                      {o.candidates.map((c) => {
                        const reasons = ((c.reasons as { reasons?: Reason[] } | null)?.reasons ?? []).filter((r) => r.label !== "Title");
                        return (
                          <li key={c.product.id} className="flex flex-wrap items-center gap-3 p-3">
                            <ProductThumb src={c.product.imageUrl} />
                            <div className="min-w-0 flex-1 basis-64">
                              <div className="flex flex-wrap items-center gap-2">
                                <Link href={`/admin/products/${c.product.id}/edit`} className="font-medium hover:text-brand">{c.product.name}</Link>
                                {c.product.status !== "PUBLISHED" && <ProductStatusBadge status={c.product.status} />}
                              </div>
                              <p className="text-xs text-fg-muted">
                                {c.product.brand?.name ?? "No brand"} · {c.product.category.name}
                                {c.product.lowestTotal !== null && <> · now from {formatINR(c.product.lowestTotal)}</>}
                                {" · "}
                                <a href={productPath(c.product.category.slug, c.product.slug)} target="_blank" rel="noopener noreferrer" className="hover:text-brand">view</a>
                              </p>
                              {reasons.length > 0 && (
                                <ul className="mt-1.5 flex flex-wrap gap-1" aria-label="Why">
                                  {reasons.map((r, i) => (
                                    <li key={i} title={r.detail}>
                                      <Badge tone={r.ok === true ? "best" : r.ok === false ? "danger" : "muted"}>
                                        {r.ok === true ? "✓" : r.ok === false ? "✕" : "?"} {r.label}{r.detail ? `: ${r.detail}` : ""}
                                      </Badge>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                            <Score value={c.score} auto={thresholds.auto} review={thresholds.review} />
                            <div className="flex gap-1.5">
                              <ActButton action={approveAction.bind(null, o.id, c.product.id)} className={buttonClass(c.score >= thresholds.review ? "primary" : "secondary", "sm")}>
                                <Check className="size-4" aria-hidden /> This one
                              </ActButton>
                              <ActButton action={dismissAction.bind(null, o.id, c.product.id)} title="Not this product" className={buttonClass("ghost", "sm")}>
                                <X className="size-4" aria-hidden /><span className="sr-only">Not {c.product.name}</span>
                              </ActButton>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </>
                ) : (
                  <p className="text-sm text-fg-muted">No similar product in the catalogue. Create it, or assign the offer by hand.</p>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
              {tab === "ignored" ? (
                <ActButton action={requeueAction.bind(null, o.id, false)} className={buttonClass("secondary", "sm")}>
                  <RotateCcw className="size-4" aria-hidden /> Back to the queue
                </ActButton>
              ) : (
                <>
                  <AssignPicker offerTitle={o.title} assign={approveAction.bind(null, o.id)} />
                  <Link href={`/admin/matching/${o.id}/new`} className={buttonClass("secondary", "sm")}>
                    <PackagePlus className="size-4" aria-hidden /> Create new product
                  </Link>
                  <ActButton action={ignoreAction.bind(null, o.id)} className={buttonClass("ghost", "sm", "ml-auto")} title="Not a product we list (accessory, bundle, wrong category)">
                    Ignore offer
                  </ActButton>
                </>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      <PageHeader
        title="Matching queue"
        description="Feed offers the matcher could not link to a product with certainty. Pick the right product, create a new one, or ignore the offer."
        actions={
          <>
            <Link href="/admin/matching/merge" className={buttonClass("secondary", "md")}>
              <GitMerge className="size-4" aria-hidden /> Merge products
            </Link>
            <ActButton action={runMatcherAction} className={buttonClass("primary", "md")}>
              <Play className="size-4" aria-hidden /> Run matcher
            </ActButton>
          </>
        }
      />
      {sp.created === "1" && <Notice>Product created as a draft and the offer linked to it.</Notice>}

      <nav aria-label="Queue" className="mb-4 flex flex-wrap gap-1 border-b border-line">
        {(Object.keys(TABS) as Tab[]).map((k) => (
          <Link
            key={k}
            href={withQuery("/admin/matching", cleanParams({ q, source, tab: k === "review" ? "" : k }))}
            aria-current={tab === k ? "page" : undefined}
            className={`-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm ${tab === k ? "border-brand font-semibold text-brand-strong" : "border-transparent text-fg-muted hover:text-fg"}`}
          >
            {TABS[k].label}
            <span className="rounded-full bg-muted px-1.5 text-[11px] font-semibold tabular-nums">{count[k].toLocaleString("en-IN")}</span>
          </Link>
        ))}
      </nav>

      <form role="search" className="mb-4 grid gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]">
        {tab !== "review" && <input type="hidden" name="tab" value={tab} />}
        <div>
          <label htmlFor="mq" className="sr-only">Search offers</label>
          <input id="mq" name="q" defaultValue={q} placeholder="Offer title, EAN, MPN or shop product ID" className={inputClass} />
        </div>
        <div>
          <label htmlFor="msrc" className="sr-only">Feed</label>
          <select id="msrc" name="source" defaultValue={source} className={selectClass}>
            <option value="">All feeds</option>
            {sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <button type="submit" className={buttonClass("secondary", "md")}>
          <Search className="size-4" aria-hidden /> Filter
        </button>
      </form>

      {tab === "review" ? (
        // Always mounted on this tab, so the result message survives the list emptying.
        <BulkApproveForm>
          {list}
          {offers.some((o) => o.candidates.length) && (
            <div className="sticky bottom-0 mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface/95 p-3 backdrop-blur">
              <BulkApproveButton />
              <span className="text-xs text-fg-muted">Tick offers whose top suggestion is right, then approve them in one go.</span>
            </div>
          )}
        </BulkApproveForm>
      ) : (
        list
      )}

      <Pager page={page} perPage={PER_PAGE} total={total} noun="offers" href={(p) => href({ page: p > 1 ? String(p) : "" })} />

      <details className="mt-10 rounded-2xl border border-line bg-surface p-6">
        <summary className="cursor-pointer text-lg font-semibold">How matching works &amp; thresholds</summary>
        <div className="mt-4 grid gap-8 lg:grid-cols-2">
          <ol className="list-decimal space-y-2 pl-5 text-sm text-fg-muted">
            <li><strong className="text-fg">EAN</strong> (checksum-checked) → linked straight away.</li>
            <li><strong className="text-fg">MPN</strong> of the same brand, Amazon ASIN or Flipkart FSN → linked straight away.</li>
            <li>
              <strong className="text-fg">Title score</strong>: words of the title (70 %), brand from Admin → Brands incl. aliases (10 %), and the
              category&apos;s “match” specs such as VRAM, capacity or chipset (20 %). A clash — another brand, 8 GB vs 16 GB, “Ti” on one side,
              5070 vs 5080 — caps the score at 50 %, so it is never linked automatically.
            </li>
            <li>Approving teaches the product the offer&apos;s EAN/MPN, so the next import matches it by identifier.</li>
            <li>“Not this one” is remembered: that product is never suggested for the offer again.</li>
          </ol>
          <ThresholdsForm auto={thresholds.auto} review={thresholds.review} canEdit={user.role === "ADMIN"} />
        </div>
      </details>
    </>
  );
}

function ProductThumb({ src }: { src: string | null }) {
  return (
    <div className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-white">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- tiny admin thumbnail
        <img src={src} alt="" width={48} height={48} loading="lazy" className="size-full object-contain" />
      ) : (
        <ImageOff className="size-4 text-fg-muted" aria-hidden />
      )}
    </div>
  );
}

/** Score as a number with a small meter; colour by the zone it falls in. */
function Score({ value, auto, review }: { value: number; auto: number; review: number }) {
  const zone = value >= auto ? "bg-best" : value >= review ? "bg-warn" : "bg-danger";
  return (
    <div className="w-20 text-right" title={`Score ${Math.round(value * 100)} % (auto ≥ ${Math.round(auto * 100)}, review ≥ ${Math.round(review * 100)})`}>
      <span className="text-sm font-bold tabular-nums">{Math.round(value * 100)} %</span>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div className={`h-full rounded-full ${zone}`} style={{ width: `${Math.round(value * 100)}%` }} />
      </div>
    </div>
  );
}
