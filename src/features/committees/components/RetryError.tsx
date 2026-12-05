"use client";

import { useRouter } from "next/navigation";
import { ErrorState } from "@/components/shared/states/ErrorState";

/** ErrorState with a "Try again" that re-renders the server page. */
export function RetryError({ title, description, requestId }: { title: string; description: string; requestId?: string }) {
  const router = useRouter();
  return <ErrorState title={title} description={description} requestId={requestId} onRetry={() => router.refresh()} />;
}
