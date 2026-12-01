"use client";

import { ErrorState } from "@/components/shared/states/ErrorState";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto w-full max-w-[440px] px-4 py-12">
      <ErrorState title="We couldn't check your invitation" description="Try again in a moment." requestId={error.digest} onRetry={reset} />
    </div>
  );
}
