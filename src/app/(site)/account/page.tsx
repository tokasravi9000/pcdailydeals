import type { Metadata } from "next";
import { Suspense } from "react";
import { BadgeCheck, CircleAlert, KeyRound, Mail } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { AccountNav } from "./account-nav";
import { DeleteAccountForm, PasswordForm, ProfileForm, ResendVerificationForm } from "./forms";
import { signOutEverywhereAction } from "./actions";

export const metadata: Metadata = { title: "My account", robots: { index: false } };

// Reads the session on every request; not part of instant-navigation validation.
export const instant = false;

export default function AccountPage({ searchParams }: PageProps<"/account">) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">My account</h1>
      <Suspense fallback={<div className="mt-6 h-11 border-b border-line" />}>
        <AccountNav />
      </Suspense>
      <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-3xl bg-muted" />}>
        <AccountContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function Section({ title, description, children, tone }: {
  title: string;
  description?: string;
  children: React.ReactNode;
  tone?: "danger";
}) {
  return (
    <section className={`rounded-3xl border bg-surface p-6 ${tone === "danger" ? "border-danger/30" : "border-line"}`}>
      <h2 className={`text-lg font-bold ${tone === "danger" ? "text-danger" : ""}`}>{title}</h2>
      {description && <p className="mt-1 text-sm text-fg-muted">{description}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

async function AccountContent({ searchParams }: Pick<PageProps<"/account">, "searchParams">) {
  const sessionUser = await requireUser("/account");
  const [sp, user] = await Promise.all([
    searchParams,
    db.user.findUniqueOrThrow({
      where: { id: sessionUser.id },
      select: {
        name: true,
        email: true,
        emailVerified: true,
        passwordHash: true,
        createdAt: true,
        accounts: { select: { provider: true } },
      },
    }),
  ]);
  const hasPassword = Boolean(user.passwordHash);
  const hasGoogle = user.accounts.some((a) => a.provider === "google");

  return (
    <div className="mt-8 space-y-6">
      {sp.welcome && (
        <Alert tone="success">
          Welcome to PCdailydeals! We sent a confirmation link to {user.email}.
        </Alert>
      )}

      <Section title="Profile">
        <dl className="mb-5 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-fg-muted">E-mail</dt>
            <dd className="mt-0.5 flex items-center gap-1.5 font-medium">
              <Mail className="size-4 text-fg-muted" aria-hidden /> {user.email}
            </dd>
          </div>
          <div>
            <dt className="text-fg-muted">Status</dt>
            <dd className="mt-0.5 font-medium">
              {user.emailVerified ? (
                <span className="inline-flex items-center gap-1.5 text-best">
                  <BadgeCheck className="size-4" aria-hidden /> E-mail confirmed
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-warn">
                  <CircleAlert className="size-4" aria-hidden /> E-mail not confirmed yet
                </span>
              )}
            </dd>
          </div>
        </dl>
        {!user.emailVerified && (
          <div className="mb-5 rounded-2xl bg-warn-soft p-4 text-sm text-warn">
            <p className="mb-3 font-medium">Confirm your e-mail to receive price alerts.</p>
            <ResendVerificationForm />
          </div>
        )}
        <ProfileForm name={user.name ?? ""} />
      </Section>

      <Section title="Sign-in methods" description="How you can log in to this account.">
        <ul className="grid gap-3 text-sm sm:grid-cols-2">
          <li className="flex items-center gap-3 rounded-2xl border border-line p-3">
            <KeyRound className="size-5 text-fg-muted" aria-hidden />
            <span className="flex-1 font-medium">E-mail &amp; password</span>
            <span className={hasPassword ? "text-best" : "text-fg-muted"}>{hasPassword ? "On" : "Not set"}</span>
          </li>
          <li className="flex items-center gap-3 rounded-2xl border border-line p-3">
            <span className="grid size-5 place-items-center text-xs font-bold text-fg-muted" aria-hidden>G</span>
            <span className="flex-1 font-medium">Google</span>
            <span className={hasGoogle ? "text-best" : "text-fg-muted"}>{hasGoogle ? "Connected" : "Not connected"}</span>
          </li>
        </ul>
        {!hasGoogle && (
          <p className="mt-3 text-xs text-fg-muted">
            To connect Google, log out and choose &quot;Continue with Google&quot; with the same Gmail address ({user.email}).
          </p>
        )}
      </Section>

      <Section
        title={hasPassword ? "Change password" : "Set a password"}
        description={hasPassword ? "Changing your password logs you out on all other devices." : "Add a password so you can also log in without Google."}
      >
        <PasswordForm hasPassword={hasPassword} />
      </Section>

      <Section title="Sessions" description="Lost a device or used a shared computer?">
        <form action={signOutEverywhereAction}>
          <button type="submit" className="h-11 rounded-xl border border-line px-4 text-sm font-semibold hover:bg-muted">
            Log out on all devices
          </button>
        </form>
      </Section>

      <Section
        title="Delete account"
        tone="danger"
        description="This removes your account, saved products, price alerts and builds. It can't be undone."
      >
        <DeleteAccountForm hasPassword={hasPassword} />
      </Section>
    </div>
  );
}
