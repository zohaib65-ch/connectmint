"use client";

import { ErrorState } from "@/components/shared/states/ErrorState";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="main" className="mx-auto w-full max-w-7xl px-4 py-6 md:px-8">
      <ErrorState title="We couldn't load the platform console" description="Check your connection and try again." requestId={error.digest} onRetry={reset} />
    </main>
  );
}
