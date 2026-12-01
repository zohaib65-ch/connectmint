"use client";

import { useRouter } from "next/navigation";
import { ErrorState } from "@/components/shared/states/ErrorState";

/** ErrorState whose Try again re-runs the server render. */
export function RetryError({ title, description, requestId }: { title: string; description: string; requestId?: string }) {
  const router = useRouter();
  return <ErrorState title={title} description={description} requestId={requestId} onRetry={() => router.refresh()} />;
}
