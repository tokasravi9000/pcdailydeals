import type { Metadata } from "next";
import { Suspense } from "react";
import { Alert } from "@/components/ui/alert";
import { AuthCard, FormSkeleton } from "../auth-card";
import { VerifyEmailForm } from "../forms";

export const metadata: Metadata = { title: "Confirm your e-mail", robots: { index: false } };

// Confirmation needs a button press (a POST), so e-mail scanners that open links can't use up the token.
export default function VerifyEmailPage({ searchParams }: PageProps<"/verify-email">) {
  return (
    <AuthCard title="Confirm your e-mail" subtitle="One click and you're ready to receive price alerts.">
      <Suspense fallback={<FormSkeleton rows={0} />}>
        <VerifyContent searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function VerifyContent({ searchParams }: Pick<PageProps<"/verify-email">, "searchParams">) {
  const { token } = await searchParams;
  if (typeof token !== "string" || !token) {
    return <Alert tone="error">This link is incomplete. Open the link from the e-mail again.</Alert>;
  }
  return <VerifyEmailForm token={token} />;
}
