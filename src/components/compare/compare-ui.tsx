"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, GitCompareArrows, Plus, X } from "lucide-react";
import clsx from "clsx";
import { buttonClass } from "@/components/ui/button";
import {
  COMPARE_MAX,
  compareHref,
  compareStore,
  useCompare,
  type CompareItem,
} from "./store";

/** "Compare" toggle for a product card (icon) or the product page (button). */
export function CompareToggle({
  item,
  variant = "button",
  className,
}: {
  item: CompareItem;
  variant?: "icon" | "button";
  className?: string;
}) {
  const items = useCompare();
  const on = items.some((i) => i.id === item.id);
  const full = !on && items.length >= COMPARE_MAX;
  const label = on
    ? "Remove from compare"
    : full
      ? `Compare holds up to ${COMPARE_MAX} products`
      : "Add to compare";

  if (variant === "icon") {
    return (
      <button
        type="button"
        onClick={() => compareStore.toggle(item)}
        disabled={full}
        aria-pressed={on}
        aria-label={`${label}: ${item.name}`}
        title={label}
        className={clsx(
          "relative z-10 grid size-8 place-items-center rounded-full border shadow-sm transition",
          on
            ? "border-brand bg-brand text-white dark:text-ink"
            : "border-line bg-surface/90 text-fg-muted hover:text-fg",
          full && "cursor-not-allowed opacity-50",
          className,
        )}
      >
        {on ? (
          <Check className="size-4" aria-hidden />
        ) : (
          <GitCompareArrows className="size-4" aria-hidden />
        )}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => compareStore.toggle(item)}
      disabled={full}
      aria-pressed={on}
      title={full ? label : undefined}
      className={buttonClass(on ? "primary" : "secondary", "sm", className)}
    >
      {on ? (
        <Check className="size-4" aria-hidden />
      ) : (
        <GitCompareArrows className="size-4" aria-hidden />
      )}
      {on ? "Added to compare" : "Compare"}
    </button>
  );
}

/** Bar pinned to the bottom of the screen while products are picked for comparison. */
export function CompareBar() {
  const items = useCompare();
  const pathname = usePathname();
  if (items.length === 0 || pathname.startsWith("/compare")) return null;

  return (
    <>
      {/* Room below the footer, so the pinned bar never hides the end of the page. */}
      <div className="h-28" aria-hidden />
      <div
        role="region"
        aria-label="Compare products"
        className="fixed inset-x-0 bottom-0 z-40 px-3 pb-3 sm:px-6 sm:pb-5"
      >
        <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface/95 p-3 shadow-2xl shadow-black/15 backdrop-blur">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <GitCompareArrows className="size-4 text-brand" aria-hidden />
            Compare{" "}
            <span className="tabular-nums text-fg-muted">
              {items.length}/{COMPARE_MAX}
            </span>
          </p>
          <ul className="order-last flex w-full min-w-0 flex-wrap gap-1.5 sm:order-none sm:w-auto sm:flex-1">
            {items.map((i) => (
              <li
                key={i.id}
                className="flex max-w-[14rem] items-center gap-1 rounded-lg bg-muted py-1 pl-2.5 pr-1 text-xs font-medium"
              >
                <span className="truncate">{i.name}</span>
                <button
                  type="button"
                  onClick={() => compareStore.remove(i.id)}
                  aria-label={`Remove ${i.name}`}
                  className="grid size-5 shrink-0 place-items-center rounded text-fg-muted hover:bg-surface hover:text-fg"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              </li>
            ))}
            {items.length === 1 && (
              <li className="hidden items-center gap-1 px-1 text-xs text-fg-muted sm:flex">
                <Plus className="size-3.5" aria-hidden /> pick at least one more
              </li>
            )}
          </ul>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => compareStore.clear()}
              className={buttonClass("ghost", "sm")}
            >
              Clear
            </button>
            {items.length >= 2 ? (
              <Link
                href={compareHref(items)}
                className={buttonClass("primary", "sm")}
              >
                Compare now
              </Link>
            ) : (
              <span
                aria-disabled
                className={buttonClass(
                  "primary",
                  "sm",
                  "pointer-events-none opacity-50",
                )}
              >
                Compare now
              </span>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

/** On the compare page the URL decides: the picked list follows it (shared links, removals). */
export function CompareSync({ items }: { items: CompareItem[] }) {
  const key = items.map((i) => i.id).join(",");
  useEffect(() => {
    compareStore.set(items);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the ids are the identity
  }, [key]);
  return null;
}
