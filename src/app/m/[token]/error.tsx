"use client";

import { Button } from "@/components/ui/button";
import { DeepLinkFrame } from "@/features/maintenance/components/DeepLinkCard";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <DeepLinkFrame camp={null}>
      <h1 className="text-xl">We couldn&apos;t open this link</h1>
      <p>Try again in a moment.</p>
      <Button className="h-11 w-full" onClick={reset}>
        Try again
      </Button>
    </DeepLinkFrame>
  );
}
