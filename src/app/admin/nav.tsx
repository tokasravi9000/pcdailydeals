"use client";

import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3, BookOpen, Boxes, Bot, FolderTree, GitMerge, LayoutDashboard, Rss, Store, Tag, Tags, Users, Link2,
} from "lucide-react";

/** `adminOnly` items are hidden from editors (the pages check again on the server). */
const NAV = [
  { href: "/admin", label: "Dashboard", Icon: LayoutDashboard, adminOnly: false },
  { href: "/admin/products", label: "Products", Icon: Boxes, adminOnly: false },
  { href: "/admin/matching", label: "Matching queue", Icon: GitMerge, adminOnly: false },
  { href: "/admin/offers", label: "Offers", Icon: Tag, adminOnly: false },
  { href: "/admin/categories", label: "Categories", Icon: FolderTree, adminOnly: false },
  { href: "/admin/brands", label: "Brands", Icon: Tags, adminOnly: false },
  { href: "/admin/sources", label: "Feeds & sources", Icon: Rss, adminOnly: true },
  { href: "/admin/shop-pages", label: "Shop pages", Icon: Link2, adminOnly: true },
  { href: "/admin/crawler", label: "Crawler", Icon: Bot, adminOnly: true },
  { href: "/admin/shops", label: "Shops", Icon: Store, adminOnly: true },
  { href: "/admin/users", label: "Users & roles", Icon: Users, adminOnly: true },
  { href: "/admin/reports", label: "Clicks & revenue", Icon: BarChart3, adminOnly: true },
  { href: "/admin/help", label: "Help", Icon: BookOpen, adminOnly: false },
] as const;

export function AdminNav({ role, queue }: { role: string | null; queue?: number }) {
  const pathname = usePathname();
  return (
    <ul className="flex gap-1 overflow-x-auto lg:flex-col">
      {NAV.filter((n) => !n.adminOnly || role === "ADMIN").map(({ href, label, Icon }) => {
        const active = href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <li key={href}>
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={clsx(
                "flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-sm",
                active ? "bg-brand-soft font-semibold text-brand-strong" : "font-medium text-fg hover:bg-muted",
              )}
            >
              <Icon className="size-4" aria-hidden /> {label}
              {href === "/admin/matching" && queue ? (
                <span className="ml-auto rounded-full bg-warn-soft px-1.5 text-[11px] font-bold tabular-nums text-warn" aria-label={`${queue} waiting for review`}>
                  {queue > 999 ? "999+" : queue}
                </span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
