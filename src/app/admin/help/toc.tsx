"use client";

import clsx from "clsx";
import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { TocItem } from "@/lib/help/guide";

type Group = { head: TocItem; items: TocItem[] };

function groupToc(toc: TocItem[]): Group[] {
  const groups: Group[] = [];
  for (const t of toc) {
    if (t.level === 2 || !groups.length) groups.push({ head: t, items: [] });
    else groups[groups.length - 1].items.push(t);
  }
  return groups;
}

/** Highlights the section currently at the top of the screen. */
function useActiveId(ids: string[]) {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    const els = ids.map((id) => document.getElementById(id)).filter((e): e is HTMLElement => Boolean(e));
    if (!els.length) return;
    const visible = new Set<string>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) visible.add(e.target.id);
          else visible.delete(e.target.id);
        }
        // The first heading (in page order) inside the band wins; otherwise keep the last one passed.
        const first = els.find((el) => visible.has(el.id));
        if (first) setActive(first.id);
        else {
          const passed = els.filter((el) => el.getBoundingClientRect().top < 120);
          if (passed.length) setActive(passed[passed.length - 1].id);
        }
      },
      { rootMargin: "-80px 0px -65% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [ids]);
  return active;
}

function TocList({ groups, active, query, onPick }: { groups: Group[]; active: string | null; query: string; onPick?: () => void }) {
  const q = query.trim().toLowerCase();
  const match = (t: TocItem) => !q || t.text.toLowerCase().includes(q);
  const shown = groups
    .map((g) => ({ ...g, items: match(g.head) ? g.items : g.items.filter(match) }))
    .filter((g) => match(g.head) || g.items.length);
  if (!shown.length) return <p className="px-2 py-3 text-sm text-fg-muted">No section matches “{query}”.</p>;
  const link = (t: TocItem, sub: boolean) => (
    <a
      href={`#${t.id}`}
      onClick={onPick}
      aria-current={active === t.id ? "location" : undefined}
      className={clsx(
        "block rounded-lg px-2 py-1 text-sm leading-5 transition-colors",
        sub ? "pl-4" : "font-semibold",
        active === t.id ? "bg-brand-soft text-brand-strong" : sub ? "text-fg-muted hover:bg-muted hover:text-fg" : "text-fg hover:bg-muted",
      )}
    >
      {t.text}
    </a>
  );
  return (
    <ul className="space-y-3">
      {shown.map((g) => (
        <li key={g.head.id}>
          {link(g.head, false)}
          {g.items.length > 0 && (
            <ul className="mt-0.5 space-y-0.5 border-l border-line pl-1">
              {g.items.map((t) => (
                <li key={t.id}>{link(t, true)}</li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}

export function HelpToc({ toc, variant }: { toc: TocItem[]; variant: "mobile" | "sidebar" }) {
  const groups = useMemo(() => groupToc(toc), [toc]);
  const ids = useMemo(() => toc.map((t) => t.id), [toc]);
  const active = useActiveId(ids);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const filter = (
    <label className="relative mb-3 block">
      <span className="sr-only">Filter sections</span>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-muted" aria-hidden />
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Filter sections…"
        className="h-9 w-full rounded-xl border border-line bg-surface pl-9 pr-3 text-sm placeholder:text-fg-muted/70 focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/15"
      />
    </label>
  );

  if (variant === "mobile")
    return (
      <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="mb-8 rounded-2xl border border-line bg-surface p-4">
        <summary className="cursor-pointer text-sm font-semibold">On this page</summary>
        <div className="mt-3">
          {filter}
          <TocList groups={groups} active={active} query={query} onPick={() => setOpen(false)} />
        </div>
      </details>
    );

  return (
    <nav aria-label="Guide sections" className="sticky top-6 max-h-[calc(100vh-3rem)] overflow-y-auto pb-6 pr-1">
      <p className="mb-3 px-2 text-xs font-semibold uppercase tracking-wide text-fg-muted">On this page</p>
      {filter}
      <TocList groups={groups} active={active} query={query} />
    </nav>
  );
}
