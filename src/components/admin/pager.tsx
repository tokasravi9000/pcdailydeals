import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonClass } from "@/components/ui/button";

/** "1–25 of 300 · Previous / Next" under admin lists. `href(page)` builds the link for a page. */
export function Pager({ page, perPage, total, noun, href }: { page: number; perPage: number; total: number; noun: string; href: (page: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / perPage));
  return (
    <nav aria-label="Pages" className="mt-4 flex items-center justify-between text-sm text-fg-muted">
      <span>{total === 0 ? `0 ${noun}` : `${(page - 1) * perPage + 1}–${Math.min(page * perPage, total)} of ${total.toLocaleString("en-IN")} ${noun}`}</span>
      <div className="flex gap-2">
        {page > 1 && (
          <Link href={href(page - 1)} className={buttonClass("secondary", "sm")}>
            <ChevronLeft className="size-4" aria-hidden /> Previous
          </Link>
        )}
        {page < pages && (
          <Link href={href(page + 1)} className={buttonClass("secondary", "sm")}>
            Next <ChevronRight className="size-4" aria-hidden />
          </Link>
        )}
      </div>
    </nav>
  );
}

/** Drops empty values so links stay short. */
export const cleanParams = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v));
export const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
