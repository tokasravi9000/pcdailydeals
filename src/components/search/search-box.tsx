"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Search } from "lucide-react";
import clsx from "clsx";
import { CategoryIcon } from "@/components/brand/category-icon";
import { formatINR } from "@/lib/money";
import type { Suggestion } from "@/lib/search/types";

type Item = { key: string; href: string; kind: "category" | "product" | "all" };

const EMPTY: Suggestion = { products: [], categories: [] };

/**
 * Search box with autocomplete (ARIA combobox). Works without JavaScript too: it is a
 * plain GET form to /search. Press "/" anywhere to focus it.
 */
export function SearchBox({ className, autoFocus, defaultValue = "" }: { className?: string; autoFocus?: boolean; defaultValue?: string }) {
  const router = useRouter();
  const id = useId();
  const listId = `${id}-list`;
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState(defaultValue);
  const [data, setData] = useState<Suggestion>(EMPTY);
  const [forQ, setForQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const query = q.trim();
  useEffect(() => {
    if (query.length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search/suggest?q=${encodeURIComponent(query)}`, { signal: ctrl.signal });
        if (res.ok) {
          setData((await res.json()) as Suggestion);
          setForQ(query);
          setActive(-1);
        }
      } catch {
        /* aborted or offline: keep the old list */
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 150);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query]);

  // "/" focuses the search box, like on many shopping sites.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName))) return;
      if (!inputRef.current || inputRef.current.offsetParent === null) return; // hidden copy (mobile/desktop)
      e.preventDefault();
      inputRef.current.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    function onDown(e: PointerEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);

  const shown = query.length >= 2 ? data : EMPTY;
  const stale = forQ !== query;
  const items: Item[] = [
    ...shown.categories.map((c) => ({ key: `c:${c.path}`, href: c.path, kind: "category" as const })),
    ...shown.products.map((p) => ({ key: `p:${p.id}`, href: p.path, kind: "product" as const })),
    ...(query.length >= 2 ? [{ key: "all", href: `/search?q=${encodeURIComponent(query)}`, kind: "all" as const }] : []),
  ];
  const visible = open && query.length >= 2;
  const optionId = (i: number) => `${id}-opt-${i}`;

  function go(href: string) {
    setOpen(false);
    inputRef.current?.blur();
    router.push(href);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!items.length) return;
      e.preventDefault();
      setOpen(true);
      setActive((a) => (e.key === "ArrowDown" ? (a + 1) % items.length : a <= 0 ? items.length - 1 : a - 1));
    } else if (e.key === "Escape") {
      if (open) setOpen(false);
      else setQ("");
    } else if (e.key === "Enter" && visible && active >= 0 && items[active]) {
      e.preventDefault();
      go(items[active].href);
    }
  }

  const option = (n: number, key: string, children: React.ReactNode, href: string) => {
    return (
      <li
        key={key}
        id={optionId(n)}
        role="option"
        aria-selected={active === n}
        onPointerMove={() => setActive(n)}
        data-href={href}
        className={clsx("flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2", active === n && "bg-muted")}
      >
        {children}
      </li>
    );
  };

  return (
    <div ref={wrapRef} className={clsx("relative", className)}>
      <form
        action="/search"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (query) go(`/search?q=${encodeURIComponent(query)}`);
        }}
      >
        <label htmlFor={`${id}-input`} className="sr-only">
          Search products
        </label>
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-muted" aria-hidden />
        <input
          ref={inputRef}
          id={`${id}-input`}
          name="q"
          type="search"
          value={q}
          autoFocus={autoFocus}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Search products, e.g. RTX 5070"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          role="combobox"
          aria-expanded={visible}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={visible && active >= 0 ? optionId(active) : undefined}
          className="h-10 w-full rounded-xl border border-line bg-muted/60 pl-9 pr-9 text-sm text-fg outline-none transition placeholder:text-fg-muted focus:border-brand/50 focus:bg-surface focus:ring-2 focus:ring-brand/20 [&::-webkit-search-cancel-button]:hidden"
        />
        {loading && <Loader2 className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-fg-muted" aria-hidden />}
      </form>

      <div
        className={clsx(
          "absolute inset-x-0 top-full z-40 mt-2 overflow-hidden md:right-auto md:w-[30rem] md:max-w-[calc(100vw-2rem)] rounded-2xl border border-line bg-surface shadow-xl shadow-black/10",
          !visible && "hidden",
        )}
      >
        <ul
          id={listId}
          role="listbox"
          aria-label="Suggestions"
          onClick={(e) => {
            const href = (e.target as HTMLElement).closest<HTMLElement>("[data-href]")?.dataset.href;
            if (href) go(href);
          }}
          className={clsx("max-h-[70vh] overflow-y-auto p-1.5", stale && "opacity-70")}>
          {shown.categories.map((c, n) =>
            option(
              n,
              `c:${c.path}`,
              <>
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand">
                  <CategoryIcon icon={c.icon} className="size-4" />
                </span>
                <span className="text-sm">
                  <span className="font-semibold">{c.name}</span>
                  <span className="block text-xs text-fg-muted">Category</span>
                </span>
              </>,
              c.path,
            ),
          )}
          {shown.products.map((p, n) =>
            option(
              shown.categories.length + n,
              `p:${p.id}`,
              <>
                <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted">
                  {p.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- feed images of any origin
                    <img src={p.imageUrl} alt="" className="max-h-full object-contain" />
                  ) : (
                    <CategoryIcon icon={p.icon} className="size-4 text-brand/60" />
                  )}
                </span>
                <span className="min-w-0 flex-1 text-sm">
                  <span className="line-clamp-2 font-medium leading-snug">{p.name}</span>
                  <span className="block text-xs text-fg-muted">
                    {p.category}
                    {!p.inStock && p.price !== null && " · out of stock"}
                  </span>
                </span>
                <span className="shrink-0 text-sm font-semibold tabular-nums">{p.price !== null ? formatINR(p.price) : "—"}</span>
              </>,
              p.path,
            ),
          )}
          {query.length >= 2 &&
            option(
              items.length - 1,
              "all",
              <span className="flex items-center gap-2 text-sm font-semibold text-brand">
                <Search className="size-4" aria-hidden />
                {!stale && shown.products.length === 0 && shown.categories.length === 0
                  ? `No quick matches. Search for “${query}”`
                  : `See all results for “${query}”`}
              </span>,
              `/search?q=${encodeURIComponent(query)}`,
            )}
        </ul>
      </div>
    </div>
  );
}
