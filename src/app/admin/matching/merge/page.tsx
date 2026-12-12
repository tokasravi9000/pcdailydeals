import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, ArrowLeftRight, GitMerge } from "lucide-react";
import { ActButton } from "@/components/admin/act-button";
import { PageHeader } from "@/components/admin/page-header";
import { one } from "@/components/admin/pager";
import { buttonClass } from "@/components/ui/button";
import { requireStaff } from "@/lib/auth/session";
import { productPath } from "@/lib/catalog/paths";
import { mergePreview } from "@/lib/matching/resolve";
import { ProductStatusBadge } from "../../products/_components/status-badge";
import { mergeAction } from "../actions";
import { MergePicker } from "./pickers";

export const metadata: Metadata = { title: "Merge products" };
export const instant = false;

type Preview = Awaited<ReturnType<typeof mergePreview>>["from"];

export default async function MergePage({ searchParams }: PageProps<"/admin/matching/merge">) {
  await requireStaff();
  const sp = await searchParams;
  const fromId = one(sp.from);
  const intoId = one(sp.into);
  const { from, into } = fromId || intoId ? await mergePreview(fromId || "-", intoId || "-") : { from: null, into: null };
  const problem =
    from && into && from.id === into.id ? "Pick two different products." :
    from?.status === "MERGED" ? "The first product was already merged." :
    into?.status === "MERGED" ? "The target was merged into another product; pick that one instead." : null;

  return (
    <>
      <PageHeader
        title="Merge products"
        description="For two pages of the same product (e.g. one created by hand, one from a feed). Everything moves to the product you keep; the other page redirects there for good."
        back={{ href: "/admin/matching", label: "Matching queue" }}
      />
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_auto_1fr]">
        <Side title="Merge this product…" product={from} picker={<Suspense><MergePicker param="from" label={from ? "Change" : "Choose product"} excludeId={into?.id} /></Suspense>} />
        <ArrowRight className="mx-auto mt-16 hidden size-6 text-fg-muted lg:block" aria-hidden />
        <Side title="…into this one (kept)" product={into} picker={<Suspense><MergePicker param="into" label={into ? "Change" : "Choose product"} excludeId={from?.id} /></Suspense>} />
      </div>

      {from && into && (
        <section className="mt-6 rounded-2xl border border-line bg-surface p-6">
          {problem ? (
            <p role="alert" className="text-sm font-medium text-danger">{problem}</p>
          ) : (
            <>
              <h2 className="text-lg font-semibold">What happens</h2>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-fg-muted">
                <li>{from._count.offers} offer{from._count.offers === 1 ? "" : "s"}, {from._count.identifiers} identifier{from._count.identifiers === 1 ? "" : "s"} (EAN/MPN) and {from._count.dailyPrices} days of price history move to “{into.name}”.</li>
                <li>{from._count.alerts} price alert{from._count.alerts === 1 ? "" : "s"}, {from._count.savedBy} saved list entr{from._count.savedBy === 1 ? "y" : "ies"}, {from._count.buildItems} PC build part{from._count.buildItems === 1 ? "" : "s"} and {from._count.clicks} recorded click{from._count.clicks === 1 ? "" : "s"} move too.</li>
                <li>Related and compatible products are combined.{into._count.images === 0 && from._count.images > 0 ? ` The ${from._count.images} photo${from._count.images === 1 ? "" : "s"} move as well (the kept product has none).` : " Photos stay with each product."}</li>
                <li><code className="font-mono">{productPath(from.category.slug, from.slug)}</code> redirects (308) to <code className="font-mono">{productPath(into.category.slug, into.slug)}</code>.</li>
                <li>“{from.name}” is kept as a merged record. This can&apos;t be undone with one click.</li>
              </ul>
              <div className="mt-5 flex flex-wrap gap-2">
                <ActButton
                  action={mergeAction.bind(null, from.id, into.id)}
                  confirm={`Merge “${from.name}” into “${into.name}”?`}
                  className={buttonClass("danger", "md")}
                >
                  <GitMerge className="size-4" aria-hidden /> Merge products
                </ActButton>
                <Link href={`/admin/matching/merge?from=${into.id}&into=${from.id}`} className={buttonClass("secondary", "md")}>
                  <ArrowLeftRight className="size-4" aria-hidden /> Swap: keep the other one
                </Link>
              </div>
            </>
          )}
        </section>
      )}
    </>
  );
}

function Side({ title, product, picker }: { title: string; product: Preview; picker: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-fg-muted">{title}</h2>
        {picker}
      </div>
      {product ? (
        <div className="flex gap-3">
          <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element -- admin thumbnail */}
            {product.imageUrl && <img src={product.imageUrl} alt="" width={64} height={64} className="size-full object-contain" />}
          </div>
          <div className="min-w-0">
            <Link href={`/admin/products/${product.id}/edit`} className="font-semibold hover:text-brand">{product.name}</Link>
            <p className="mt-0.5 text-xs text-fg-muted">{product.brand?.name ?? "No brand"} · {product.category.name}</p>
            <div className="mt-1.5"><ProductStatusBadge status={product.status} /></div>
            <p className="mt-2 text-xs text-fg-muted">
              {product._count.offers} offers · {product._count.identifiers} identifiers · {product._count.alerts} alerts · {product._count.images} photos
            </p>
          </div>
        </div>
      ) : (
        <p className="text-sm text-fg-muted">No product chosen.</p>
      )}
    </section>
  );
}
