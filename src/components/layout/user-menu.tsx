import Link from "next/link";
import { ChevronDown, CircleUserRound, LayoutDashboard, LogOut } from "lucide-react";
import { signOutAction } from "@/app/(site)/(auth)/actions";
import { buttonClass } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/session";

export async function UserMenu() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <>
        <Link href="/login" className={buttonClass("ghost", "sm")}>
          Log in
        </Link>
        <Link href="/register" className={buttonClass("primary", "sm")}>
          Sign up
        </Link>
      </>
    );
  }

  const label = user.name || user.email || "Account";
  return (
    <details className="group relative">
      <summary className="flex h-9 cursor-pointer list-none items-center gap-2 rounded-full border border-line bg-surface pl-1 pr-3 text-sm font-medium hover:bg-muted [&::-webkit-details-marker]:hidden">
        {user.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- Google avatar, tiny, external host
          <img src={user.image} alt="" className="size-7 rounded-full" referrerPolicy="no-referrer" />
        ) : (
          <span className="grid size-7 place-items-center rounded-full bg-brand-soft text-xs font-bold uppercase text-brand-strong">
            {label.slice(0, 1)}
          </span>
        )}
        <span className="hidden max-w-36 truncate sm:inline">{label}</span>
        <ChevronDown className="size-4 text-fg-muted transition group-open:rotate-180" aria-hidden />
      </summary>
      <div className="absolute right-0 mt-2 w-56 overflow-hidden rounded-2xl border border-line bg-surface p-1.5 shadow-xl shadow-black/5">
        <p className="truncate px-3 pb-2 pt-1.5 text-xs text-fg-muted">{user.email}</p>
        <Link href="/account" className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-muted">
          <CircleUserRound className="size-4" aria-hidden /> My account
        </Link>
        {(user.role === "ADMIN" || user.role === "EDITOR") && (
          <Link href="/admin" className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-muted">
            <LayoutDashboard className="size-4" aria-hidden /> Admin panel
          </Link>
        )}
        <form action={signOutAction}>
          <button type="submit" className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-danger hover:bg-muted">
            <LogOut className="size-4" aria-hidden /> Log out
          </button>
        </form>
      </div>
    </details>
  );
}

export function UserMenuSkeleton() {
  return <div className="h-9 w-32 animate-pulse rounded-full bg-muted" aria-hidden />;
}
