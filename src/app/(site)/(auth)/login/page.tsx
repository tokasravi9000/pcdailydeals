import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Alert } from "@/components/ui/alert";
import { googleEnabled } from "@/lib/env";
import { safeRedirect } from "@/lib/safe-redirect";
import { AuthCard, FormSkeleton } from "../auth-card";
import { LoginForm } from "../forms";
import { GoogleButton } from "../google-button";

export const metadata: Metadata = { title: "Log in", robots: { index: false } };

const ERRORS: Record<string, string> = {
  google_unverified: "Your Google account has no verified e-mail address, so we can't sign you in with it.",
  AccessDenied: "Sign-in was cancelled or not allowed.",
  OAuthCallbackError: "Google sign-in didn't complete. Please try again.",
  OAuthSignin: "Google sign-in didn't complete. Please try again.",
  Configuration: "Sign-in is temporarily unavailable. Please try again later.",
};

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthCard
      title="Welcome back"
      subtitle="Log in to see your saved products and price alerts."
      footer={
        <>
          New here?{" "}
          <Link href="/register" className="font-semibold text-brand hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <Suspense fallback={<FormSkeleton />}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function LoginContent({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const sp = await searchParams;
  const param = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const raw = param("callbackUrl");
  const callbackUrl = raw ? safeRedirect(raw) : undefined;
  const error = param("error");

  return (
    <>
      {param("reset") && (
        <Alert tone="success" className="mb-5">
          Your password was changed. Log in with your new password.
        </Alert>
      )}
      {error && (
        <Alert tone="error" className="mb-5">
          {ERRORS[error] ?? "Sign-in failed. Please try again."}
        </Alert>
      )}
      {googleEnabled && <GoogleButton callbackUrl={callbackUrl} />}
      <LoginForm callbackUrl={callbackUrl} />
    </>
  );
}
