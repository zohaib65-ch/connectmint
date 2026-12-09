import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { AuthFrame } from "@/features/auth/components/AuthFrame";
import { EnrollmentCodeForm } from "@/features/auth/components/EnrollmentCodeForm";
import { api } from "@/lib/api";
import { getSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Join your community" };

/** AUTH-05. Unverified accounts verify first; the code waits in sessionStorage (rule 5). */
export default function JoinPage() {
  return (
    <AuthFrame>
      <Suspense
        fallback={
          <div
            role="status"
            aria-label="Loading"
            className="w-full space-y-4 rounded-card border bg-card p-4 md:p-6 lg:max-w-[440px] shadow-card"
          >
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-10 w-full" />
          </div>
        }
      >
        <Join />
      </Suspense>
    </AuthFrame>
  );
}

async function Join() {
  const session = await getSession();
  let signedIn = false;
  if (session.token) {
    const me = await api.me(session).catch(() => null);
    if (me && !me.verified) redirect("/verify?next=%2Fjoin");
    signedIn = Boolean(me);
  }
  return <EnrollmentCodeForm signedIn={signedIn} />;
}
