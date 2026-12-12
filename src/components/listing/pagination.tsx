import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import clsx from "clsx";
import { hrefFor, type FilterState } from "@/lib/catalog/filters";

export function Pagination({ base, state, pages }: { base: string; state: FilterState; pages: number }) {
  if (pages <= 1) return null;
  const current = Math.min(state.page, pages);
  const nums = [...new Set([1, current - 1, current, current + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const link = (page: number) => hrefFor(base, { ...state, page });
  const item = "grid h-10 min-w-10 place-items-center rounded-xl border px-3 text-sm font-semibold";
  return (
    <nav aria-label="Pagination" className="mt-10 flex items-center justify-center gap-1.5">
      {current > 1 && (
        <Link href={link(current - 1)} className={clsx(item, "border-line hover:bg-muted")} aria-label="Previous page">
          <ChevronLeft className="size-4" aria-hidden />
        </Link>
      )}
      {nums.map((n, i) => (
        <span key={n} className="flex items-center gap-1.5">
          {i > 0 && n - nums[i - 1] > 1 && <span className="px-1 text-fg-muted">…</span>}
          <Link
            href={link(n)}
            aria-current={n === current ? "page" : undefined}
            className={clsx(item, n === current ? "border-brand bg-brand text-white dark:text-ink" : "border-line hover:bg-muted")}
          >
            {n}
          </Link>
        </span>
      ))}
      {current < pages && (
        <Link href={link(current + 1)} className={clsx(item, "border-line hover:bg-muted")} aria-label="Next page">
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      )}
    </nav>
  );
}
