import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { WizardShell } from "@/components/layout/WizardShell";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Skeleton } from "@/components/ui/skeleton";
import { AuthCard } from "@/features/auth/components/AuthCard";
import { AuthFrame } from "@/features/auth/components/AuthFrame";
import { RetryError } from "@/features/auth/components/RetryError";
import { VerifyForm } from "@/features/auth/components/VerifyForm";
import { safeAuthNext } from "@/features/auth/lib/next";
import { routeAfterSignIn } from "@/features/auth/lib/routing";
import { SETUP_START, SETUP_STEPS } from "@/features/auth/lib/wizard";
import { api, ApiError } from "@/lib/api";
import { getSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Check your email" };

type Props = { searchParams: Promise<{ next?: string | string[] }> };

/** AUTH-07 */
export default function VerifyPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<VerifyFallback />}>
      <Verify searchParams={searchParams} />
    </Suspense>
  );
}

function VerifyFallback() {
  return (
    <AuthFrame>
      <AuthCard title="Check your email">
        <Skeleton role="status" aria-label="Loading" className="h-5 w-full" />
      </AuthCard>
    </AuthFrame>
  );
}

async function Verify({ searchParams }: Props) {
  const raw = (await searchParams).next;
  const next = safeAuthNext(Array.isArray(raw) ? raw[0] : raw);
  const session = await getSession();
  if (!session.token) redirect(`/login?next=${encodeURIComponent(next ? `/verify?next=${next}` : "/verify")}`);
  let me;
  try {
    me = await api.me(session);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect("/login?next=%2Fverify");
    return (
      <AuthFrame>
        <div className="w-full lg:max-w-[400px]">
          <h1 className="sr-only">Check your email</h1>
          <RetryError
            title="We couldn't load your account"
            description="The server didn't respond. Try again."
            requestId={e instanceof ApiError ? e.problem.requestId : undefined}
          />
        </div>
      </AuthFrame>
    );
  }
  if (me.verified) redirect(await routeAfterSignIn(session, next));

  const intro = (
    <p>
      We sent a 6-digit code to <span className="font-medium break-all">{me.email}</span>. Enter it below.
    </p>
  );

  if (next === SETUP_START)
    return (
      <>
        <OfflineBanner />
        <WizardShell steps={SETUP_STEPS} current={0} title="Check your email">
          <div className="w-full max-w-[480px] space-y-6">
            {intro}
            <VerifyForm next={next} />
          </div>
        </WizardShell>
      </>
    );

  return (
    <AuthFrame>
      <AuthCard title="Check your email">
        {intro}
        <VerifyForm next={next} />
      </AuthCard>
    </AuthFrame>
  );
}
