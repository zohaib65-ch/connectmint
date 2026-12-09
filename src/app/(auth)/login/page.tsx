import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard } from "@/features/auth/components/AuthCard";
import { AuthFrame } from "@/features/auth/components/AuthFrame";
import { LoginForm } from "@/features/auth/components/LoginForm";
import { mock } from "@/lib/api";

export const metadata: Metadata = { title: "Sign in" };

/** AUTH-01: split screen. Brand panel on large screens; form (and, in mock mode, the test-account picker) on the right. */
export default function LoginPage() {
  // Mock mode: one "Use demo" button signs in as the demo resident; other test accounts sign in by email.
  const demo = mock?.demoAccounts().some((a) => a.key === "resident");
  return (
    <AuthFrame>
      <AuthCard title="Resident login" description="Welcome back. Sign in to see what's happening.">
        <Suspense>
          <LoginForm demo={demo} />
        </Suspense>
      </AuthCard>
    </AuthFrame>
  );
}
