"use client";

import { useRouter } from "next/navigation";
import { ErrorState } from "@/components/shared/states/ErrorState";

/** Server error with `Try again` (router.refresh()) and the request id. */
export function MapError({ title, description, requestId }: { title: string; description: string; requestId?: string }) {
  const router = useRouter();
  return <ErrorState title={title} description={description} requestId={requestId} onRetry={() => router.refresh()} />;
}
