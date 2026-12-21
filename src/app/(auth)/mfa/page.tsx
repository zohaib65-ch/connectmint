import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { AuthCard } from "@/features/auth/components/AuthCard";
import { AuthFrame } from "@/features/auth/components/AuthFrame";
import { RetryError } from "@/features/auth/components/RetryError";
import { safeAuthNext } from "@/features/auth/lib/next";
import { routeAfterSignIn } from "@/features/auth/lib/routing";
import { MfaChallengeForm } from "@/features/security/components/SecurityScreens";
import { api, ApiError } from "@/lib/api";
import { getSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Two-step verification" };

type Props = { searchParams: Promise<{ next?: string | string[] }> };

/** AUTH-10 (M4 Batch 6): the second step after a password sign-in for people with two-step verification. */
export default function MfaPage({ searchParams }: Props) {
  return (
    <Suspense
      fallback={
        <AuthFrame>
          <AuthCard title="Two-step verification">
            <Skeleton role="status" aria-label="Loading" className="h-12 w-full" />
          </AuthCard>
        </AuthFrame>
      }
    >
      <Mfa searchParams={searchParams} />
    </Suspense>
  );
}

async function Mfa({ searchParams }: Props) {
  const raw = (await searchParams).next;
  const next = safeAuthNext(Array.isArray(raw) ? raw[0] : raw);
  const session = await getSession();
  if (!session.token) redirect("/login");
  let challenge;
  try {
    challenge = await api.mfaChallenge(session);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect("/login");
    return (
      <AuthFrame>
        <div className="w-full lg:max-w-[400px]">
          <h1 className="sr-only">Two-step verification</h1>
          <RetryError title="We couldn't load this step" description="The server didn't respond. Try again." requestId={e instanceof ApiError ? e.problem.requestId : undefined} />
        </div>
      </AuthFrame>
    );
  }
  if (!challenge.needed) redirect(await routeAfterSignIn(session, next));
  return (
    <AuthFrame>
      <AuthCard title="Two-step verification" description="Enter the code from your authenticator app to finish signing in.">
        <MfaChallengeForm next={next} backupCodesLeft={challenge.status.backupCodesLeft} />
      </AuthCard>
    </AuthFrame>
  );
}
