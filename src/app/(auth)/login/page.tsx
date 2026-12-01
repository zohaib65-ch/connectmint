import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard } from "@/features/auth/components/AuthCard";
import { AuthFrame } from "@/features/auth/components/AuthFrame";
import { DemoAccountPicker } from "@/features/auth/components/DemoAccountPicker";
import { LoginForm } from "@/features/auth/components/LoginForm";
import { mock } from "@/lib/api";

export const metadata: Metadata = { title: "Sign in" };

/** AUTH-01. In mock mode the "Sign in as" picker lists the seeded test accounts beside the form. */
export default function LoginPage() {
  const accounts = mock?.demoAccounts() ?? [];
  return (
    <AuthFrame
      aside={
        accounts.length ? (
          <Suspense>
            <DemoAccountPicker accounts={accounts} />
          </Suspense>
        ) : null
      }
    >
      <AuthCard title="Sign in to ConnectMint">
        <Suspense>
          <LoginForm />
        </Suspense>
      </AuthCard>
    </AuthFrame>
  );
}
