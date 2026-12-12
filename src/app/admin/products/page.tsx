import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, ImageOff, Plus, Search } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { Notice, PageHeader } from "@/components/admin/page-header";
import { RelativeTime } from "@/components/ui/relative-time";
import { buttonClass } from "@/components/ui/button";
import { inputClass, selectClass } from "@/components/ui/styles";
import { descendantIdsOf, flattenTree } from "@/lib/admin/categories";
import { requireStaff } from "@/lib/auth/session";
import { productPath, withQuery } from "@/lib/catalog/paths";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { ProductRowActions } from "./_components/row-actions";
import { ProductStatusBadge } from "./_components/status-badge";

export const metadata: Metadata = { title: "Products" };
export const instant = false;

const PER_PAGE = 25;
const SORTS = {
  updated: { label: "Last updated", orderBy: { updatedAt: "desc" } },
  created: { label: "Newest", orderBy: { createdAt: "desc" } },
  name: { label: "Name A–Z", orderBy: { name: "asc" } },
  "price-asc": { label: "Price: low → high", orderBy: { lowestTotal: { sort: "asc", nulls: "last" } } },
  "price-desc": { label: "Price: high → low", orderBy: { lowestTotal: { sort: "desc", nulls: "last" } } },
  offers: { label: "Most offers", orderBy: { offerCount: "desc" } },
} satisfies Record<string, { label: string; orderBy: Prisma.ProductOrderByWithRelationInput }>;
type SortKey = keyof typeof SORTS;
const STATUSES = { "": "All statuses", PUBLISHED: "Published", DRAFT: "Drafts", ARCHIVED: "Archived", MERGED: "Merged" } as const;

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default async function ProductsPage({ searchParams }: PageProps<"/admin/products">) {
  await requireStaff();
  const sp = await searchParams;
  const q = one(sp.q).trim().slice(0, 100);
  const category = one(sp.category);
  const brand = one(sp.brand);
  const status = one(sp.status) in STATUSES ? (one(sp.status) as keyof typeof STATUSES) : "";
  const sort: SortKey = one(sp.sort) in SORTS ? (one(sp.sort) as SortKey) : "updated";
  const page = Math.max(1, Number.parseInt(one(sp.page), 10) || 1);

  const [cats, brands] = await Promise.all([
    db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, parentId: true, slug: true, sortOrder: true } }),
    db.brand.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  const tokens = q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  const where: Prisma.ProductWhereInput = {
    categoryId: category ? { in: [category, ...descendantIdsOf(cats, category)] } : undefined,
    brandId: brand === "none" ? null : brand || undefined,
    status: status || undefined,
    AND: tokens.map((t) => ({
      OR: [
        { name: { contains: t, mode: "insensitive" as const } },
        { slug: { contains: t } },
        { mpn: { contains: t, mode: "insensitive" as const } },
        { identifiers: { some: { value: { contains: t.toUpperCase() } } } },
      ],
    })),
  };

  const [total, rows, counts] = await Promise.all([
    db.product.count({ where }),
    db.product.findMany({
      where,
      orderBy: [SORTS[sort].orderBy, { id: "asc" }],
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      select: {
        id: true, name: true, slug: true, status: true, imageUrl: true, lowestTotal: true, offerCount: true, inStockCount: true, updatedAt: true,
        category: { select: { name: true, slug: true } },
        brand: { select: { name: true } },
      },
    }),
    db.product.groupBy({ by: ["status"], _count: true }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const params = { q, category, brand, status, sort: sort === "updated" ? "" : sort };
  const clean = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v));
  const href = (over: Record<string, string>) => withQuery("/admin/products", clean({ ...params, ...over }));
  const returnTo = withQuery("/admin/products", clean({ ...params, page: page > 1 ? String(page) : "" }));
  const count = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;

  return (
    <>
      <PageHeader
        title="Products"
        description={`${count("PUBLISHED")} published · ${count("DRAFT")} drafts · ${count("ARCHIVED")} archived`}
        actions={
          <Link href="/admin/products/new" className={buttonClass("primary", "md")}>
            <Plus className="size-4" aria-hidden /> New product
          </Link>
        }
      />
      {typeof sp.deleted === "string" && <Notice>“{sp.deleted}” deleted.</Notice>}

      <form role="search" className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))_auto]">
        <div>
          <label htmlFor="pq" className="sr-only">Search</label>
          <input id="pq" name="q" defaultValue={q} placeholder="Name, slug, EAN or MPN" className={inputClass} />
        </div>
        <div>
          <label htmlFor="pcat" className="sr-only">Category</label>
          <select id="pcat" name="category" defaultValue={category} className={selectClass}>
            <option value="">All categories</option>
            {flattenTree(cats).map(({ c, depth }) => (
              <option key={c.id} value={c.id}>{"  ".repeat(depth - 1)}{c.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="pbrand" className="sr-only">Brand</label>
          <select id="pbrand" name="brand" defaultValue={brand} className={selectClass}>
            <option value="">All brands</option>
            <option value="none">No brand</option>
            {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="pstatus" className="sr-only">Status</label>
          <select id="pstatus" name="status" defaultValue={status} className={selectClass}>
            {Object.entries(STATUSES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="psort" className="sr-only">Sort</label>
          <select id="psort" name="sort" defaultValue={sort} className={selectClass}>
            {Object.entries(SORTS).map(([v, s]) => <option key={v} value={v}>{s.label}</option>)}
          </select>
        </div>
        <button type="submit" className={buttonClass("secondary", "md")}>
          <Search className="size-4" aria-hidden /> Filter
        </button>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full min-w-[880px] text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-fg-muted">
            <tr>
              <th scope="col" className="w-16 px-4 py-3"><span className="sr-only">Image</span></th>
              <th scope="col" className="px-2 py-3 font-semibold">Product</th>
              <th scope="col" className="px-4 py-3 font-semibold">Category</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">Lowest</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">Offers</th>
              <th scope="col" className="px-4 py-3 font-semibold">Status</th>
              <th scope="col" className="px-4 py-3 font-semibold">Updated</th>
              <th scope="col" className="w-12 px-2 py-3"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-fg-muted">
                  {q || category || brand || status ? "No products match these filters." : "No products yet."}
                </td>
              </tr>
            )}
            {rows.map((p) => {
              const path = productPath(p.category.slug, p.slug);
              return (
                <tr key={p.id} className="hover:bg-muted/50">
                  <td className="px-4 py-2">
                    <div className="grid size-11 place-items-center overflow-hidden rounded-lg border border-line bg-white">
                      {p.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- tiny admin thumbnail
                        <img src={p.imageUrl} alt="" width={44} height={44} loading="lazy" className="size-full object-contain" />
                      ) : (
                        <ImageOff className="size-4 text-fg-muted" aria-hidden />
                      )}
                    </div>
                  </td>
                  <td className="max-w-md px-2 py-2">
                    <Link href={`/admin/products/${p.id}/edit`} className="line-clamp-2 font-medium hover:text-brand">{p.name}</Link>
                    <div className="mt-0.5 text-xs text-fg-muted">{p.brand?.name ?? "No brand"}</div>
                  </td>
                  <td className="px-4 py-2 text-fg-muted">{p.category.name}</td>
                  <td className="px-4 py-2 text-right font-semibold tabular-nums">{p.lowestTotal !== null ? formatINR(p.lowestTotal) : <span className="font-normal text-fg-muted">—</span>}</td>
                  <td className="px-4 py-2 text-right tabular-nums">
                    {p.offerCount}
                    {p.offerCount > 0 && <span className="text-xs text-fg-muted"> ({p.inStockCount} in stock)</span>}
                  </td>
                  <td className="px-4 py-2"><ProductStatusBadge status={p.status} /></td>
                  <td className="px-4 py-2 text-xs text-fg-muted"><RelativeTime iso={p.updatedAt.toISOString()} /></td>
                  <td className="px-2 py-2 text-right">
                    <ProductRowActions id={p.id} name={p.name} status={p.status} path={path} returnTo={returnTo} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <nav aria-label="Pages" className="mt-4 flex items-center justify-between text-sm text-fg-muted">
        <span>
          {total === 0 ? "0 products" : `${(page - 1) * PER_PAGE + 1}–${Math.min(page * PER_PAGE, total)} of ${total.toLocaleString("en-IN")}`}
        </span>
        <div className="flex gap-2">
          {page > 1 ? (
            <Link href={href({ page: page - 1 > 1 ? String(page - 1) : "" })} className={buttonClass("secondary", "sm")}>
              <ChevronLeft className="size-4" aria-hidden /> Previous
            </Link>
          ) : null}
          {page < pages ? (
            <Link href={href({ page: String(page + 1) })} className={buttonClass("secondary", "sm")}>
              Next <ChevronRight className="size-4" aria-hidden />
            </Link>
          ) : null}
        </div>
      </nav>
    </>
  );
}
