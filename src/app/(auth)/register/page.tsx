import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { WizardShell } from "@/components/layout/WizardShell";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { RegisterForm } from "@/features/auth/components/RegisterForm";
import { routeAfterSignIn } from "@/features/auth/lib/routing";
import { SETUP_START, SETUP_STEPS } from "@/features/auth/lib/wizard";
import { getSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Set up ConnectMint for your camp" };

/** AUTH-06: wizard step 1. A signed-in user is routed by rule 2 instead. */
export default function RegisterPage() {
  return (
    <>
      <OfflineBanner />
      <WizardShell
        steps={SETUP_STEPS}
        current={0}
        title="Set up ConnectMint for your camp"
        description="Create your account first. You'll name your camp and choose a plan after you verify your email."
      >
        <Suspense>
          <SignedInRedirect />
        </Suspense>
        <div className="w-full max-w-[480px] space-y-6">
          <RegisterForm mode={{ kind: "register", next: SETUP_START }} />
          <p className="text-sm">
            Already have an account?{" "}
            <Link href="/login" className="text-[var(--spruce)] underline underline-offset-4">
              Sign in
            </Link>
          </p>
        </div>
      </WizardShell>
    </>
  );
}

async function SignedInRedirect() {
  const session = await getSession();
  if (!session.token) return null;
  const to = await routeAfterSignIn(session, null).catch(() => null);
  if (to) redirect(to);
  return null;
}
