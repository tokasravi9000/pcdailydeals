import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { googleEnabled } from "@/lib/env";
import { safeRedirect } from "@/lib/safe-redirect";
import { AuthCard, FormSkeleton } from "../auth-card";
import { RegisterForm } from "../forms";
import { GoogleButton } from "../google-button";

export const metadata: Metadata = { title: "Create an account", robots: { index: false } };

export default function RegisterPage({ searchParams }: PageProps<"/register">) {
  return (
    <AuthCard
      title="Create your free account"
      subtitle="Save products, set price drop alerts and keep your PC builds."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-brand hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <Suspense fallback={<FormSkeleton rows={3} />}>
        <RegisterContent searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function RegisterContent({ searchParams }: Pick<PageProps<"/register">, "searchParams">) {
  const sp = await searchParams;
  const callbackUrl = typeof sp.callbackUrl === "string" ? safeRedirect(sp.callbackUrl) : undefined;
  return (
    <>
      {googleEnabled && <GoogleButton callbackUrl={callbackUrl} />}
      <RegisterForm callbackUrl={callbackUrl} />
    </>
  );
}
