"use client";

// Loading skeletons shaped like AI-01 and AI-02, and the retryable server error.

import { useRouter } from "next/navigation";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";

export function AssistantHomeSkeleton() {
  return (
    <div role="status" aria-label="Loading Connect AI" className="flex flex-col gap-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-full max-w-xl" />
      </div>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex flex-col gap-3 rounded-card border bg-card p-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="size-10 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-3 w-72 max-w-full" />
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function AgentChatSkeleton() {
  return (
    <div role="status" aria-label="Loading the conversation" className="flex flex-col gap-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="hidden flex-col gap-2 lg:flex">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
        <div className="flex max-w-[760px] flex-col gap-4 rounded-card border p-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className={i % 2 ? "ml-auto h-10 w-1/2" : "h-24 w-4/5"} />
          ))}
          <Skeleton className="mt-6 h-16 w-full" />
        </div>
      </div>
    </div>
  );
}

export function AiRetryError({ title, requestId }: { title: string; requestId?: string }) {
  const router = useRouter();
  return (
    <ErrorState title={title} description="The server didn't respond. Try again." requestId={requestId} onRetry={() => router.refresh()} />
  );
}
