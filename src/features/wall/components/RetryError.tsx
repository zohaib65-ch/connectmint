"use client";

import { useRouter } from "next/navigation";
import { ErrorState } from "@/components/shared/states/ErrorState";

export function RetryError({ description, requestId }: { description: string; requestId?: string }) {
  const router = useRouter();
  return <ErrorState description={description} requestId={requestId} onRetry={() => router.refresh()} retryLabel="Try again" />;
}
