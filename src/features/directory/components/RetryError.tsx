"use client";

import { useRouter } from "next/navigation";
import { ErrorState } from "@/components/shared/states/ErrorState";

/** Server error with `Try again`, which re-runs the Server Component. */
export function RetryError({ title, requestId }: { title: string; requestId?: string }) {
  const router = useRouter();
  return (
    <ErrorState title={title} description="Check your connection and try again." requestId={requestId} onRetry={() => router.refresh()} />
  );
}
