"use client";

import { ErrorState } from "@/components/shared/states/ErrorState";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="main" className="w-full max-w-[672px] px-4 py-8 md:px-8">
      <ErrorState
        title="We couldn't load your communities"
        description="Check your connection and try again."
        requestId={error.digest}
        onRetry={reset}
      />
    </main>
  );
}
