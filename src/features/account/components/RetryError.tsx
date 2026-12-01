"use client";

import { useRouter } from "next/navigation";
import { ErrorState } from "@/components/shared/states/ErrorState";

export function RetryError({ title, requestId }: { title: string; requestId?: string }) {
  const router = useRouter();
  return (
    <ErrorState
      title={title}
      description="The server didn't answer. Check your connection, then try again. If it keeps happening, share the reference with your camp admin."
      requestId={requestId}
      onRetry={() => router.refresh()}
    />
  );
}
