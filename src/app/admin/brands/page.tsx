import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import { Notice, PageHeader } from "@/components/admin/page-header";
import { buttonClass } from "@/components/ui/button";
import { inputClass } from "@/components/ui/styles";
import { requireStaff } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { BrandForm } from "./forms";

export const metadata: Metadata = { title: "Brands" };
export const instant = false;

export default async function BrandsPage({ searchParams }: PageProps<"/admin/brands">) {
  await requireStaff();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 60) : "";
  const brands = await db.brand.findMany({
    where: q
      ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { slug: { contains: q.toLowerCase() } }, { aliases: { has: q } }] }
      : undefined,
    orderBy: { name: "asc" },
    include: { _count: { select: { products: true } } },
  });

  return (
    <>
      <PageHeader title="Brands" description="Brand names and the spellings feeds use for them. Aliases let the importer turn “ASUSTeK COMPUTER” into ASUS." />
      {typeof sp.created === "string" && <Notice>Brand “{sp.created}” added.</Notice>}
      {sp.deleted && <Notice>Brand deleted.</Notice>}

      <details className="mb-6 rounded-2xl border border-line bg-surface" open={brands.length === 0 && !q}>
        <summary className="cursor-pointer px-6 py-4 text-sm font-semibold">+ Add a brand</summary>
        <div className="border-t border-line p-6">
          <BrandForm initialValues={{ name: "", slug: "", logoUrl: "", aliases: "" }} />
        </div>
      </details>

      <form role="search" className="mb-4 flex max-w-md gap-2">
        <label htmlFor="brand-q" className="sr-only">Search brands</label>
        <input id="brand-q" name="q" defaultValue={q} placeholder="Search brands or aliases" className={inputClass} />
        <button type="submit" className={buttonClass("secondary", "md")} aria-label="Search">
          <Search className="size-4" aria-hidden />
        </button>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-fg-muted">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">Brand</th>
              <th scope="col" className="px-4 py-3 font-semibold">Aliases</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">Products</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {brands.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-8 text-center text-fg-muted">{q ? `No brand matches “${q}”.` : "No brands yet."}</td>
              </tr>
            )}
            {brands.map((b) => (
              <tr key={b.id} className="hover:bg-muted/50">
                <td className="px-4 py-2.5">
                  <Link href={`/admin/brands/${b.id}`} className="font-medium hover:text-brand">{b.name}</Link>
                  <span className="ml-2 font-mono text-xs text-fg-muted">{b.slug}</span>
                </td>
                <td className="px-4 py-2.5 text-fg-muted">{b.aliases.join(", ") || "—"}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{b._count.products}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
