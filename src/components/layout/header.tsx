import Link from "next/link";
import { Percent } from "lucide-react";
import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { CategoryIcon } from "@/components/brand/category-icon";
import { getMenu } from "@/lib/catalog/categories";
import { SearchBox } from "@/components/search/search-box";
import { UserMenu, UserMenuSkeleton } from "./user-menu";

export async function Header() {
  const groups = await getMenu();
  const menu = groups.flatMap((g) => g.children);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/85 backdrop-blur supports-[backdrop-filter]:bg-surface/70">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
        <Link href="/" aria-label="PCdailydeals home" className="shrink-0">
          <Logo />
        </Link>
        <SearchBox className="hidden w-56 shrink-0 md:block xl:w-64 2xl:w-80" />
        <nav aria-label="Categories" className="hidden min-w-0 flex-1 lg:block">
          <ul className="flex items-center gap-1 overflow-x-auto">
            <li>
              <Link
                href="/deals"
                className="flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold text-deal transition hover:bg-muted"
              >
                <Percent className="hidden size-4 2xl:block" aria-hidden />
                Deals
              </Link>
            </li>
            {menu.map((c) => (
              <li key={c.id}>
                <Link
                  href={c.path}
                  className="flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium text-fg-muted transition hover:bg-muted hover:text-fg"
                >
                  <CategoryIcon icon={c.icon} className="hidden size-4 2xl:block" />
                  {c.shortName ?? c.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Suspense fallback={<UserMenuSkeleton />}>
            <UserMenu />
          </Suspense>
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 pb-3 sm:px-6 md:hidden">
        <SearchBox />
      </div>
    </header>
  );
}
