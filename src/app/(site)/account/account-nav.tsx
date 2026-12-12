"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BellRing, Heart, UserRound } from "lucide-react";
import clsx from "clsx";

const TABS = [
  { href: "/account", label: "Profile", Icon: UserRound },
  { href: "/account/saved", label: "Saved products", Icon: Heart },
  { href: "/account/alerts", label: "Price alerts", Icon: BellRing },
];

export function AccountNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Account" className="mt-6 flex gap-1 overflow-x-auto border-b border-line">
      {TABS.map(({ href, label, Icon }) => {
        const on = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={on ? "page" : undefined}
            className={clsx(
              "-mb-px inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-semibold",
              on ? "border-brand text-fg" : "border-transparent text-fg-muted hover:text-fg",
            )}
          >
            <Icon className="size-4" aria-hidden /> {label}
          </Link>
        );
      })}
    </nav>
  );
}
