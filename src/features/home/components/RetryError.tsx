"use client";

import { useRouter } from "next/navigation";
import { ErrorState } from "@/components/shared/states/ErrorState";

/** Inline ErrorState for one server-loaded section; Try again refetches the route. */
export function RetryError({ title, description, requestId }: { title: string; description?: string; requestId?: string }) {
  const router = useRouter();
  return (
    <ErrorState
      title={title}
      description={description ?? "Check your connection, then try again."}
      requestId={requestId}
      onRetry={() => router.refresh()}
    />
  );
}
