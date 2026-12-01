"use client";

import { ErrorState } from "@/components/shared/states/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";

/** Route-level loading state: header, then two content blocks, shaped like a section page. */
export function SectionLoading() {
  return (
    <div role="status" aria-label="Loading" className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

/** Route-level server error with retry (error.tsx). */
export function SectionError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <ErrorState
      title="We couldn't load this page"
      description="Something on our side failed while loading this page. Try again; if it keeps happening, share the reference with your camp admin."
      requestId={error.digest}
      onRetry={reset}
    />
  );
}
