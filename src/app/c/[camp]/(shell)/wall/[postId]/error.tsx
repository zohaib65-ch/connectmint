"use client";

import { ErrorState } from "@/components/shared/states/ErrorState";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorState description="We couldn't load this post. Try again." onRetry={reset} retryLabel="Try again" />;
}
