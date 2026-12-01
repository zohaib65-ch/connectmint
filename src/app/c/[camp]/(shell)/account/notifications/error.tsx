"use client";

import { ErrorState } from "@/components/shared/states/ErrorState";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorState title="We couldn't load your notification settings. Try again." requestId={error.digest} onRetry={reset} />;
}
