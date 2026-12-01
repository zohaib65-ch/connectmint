"use client";

import { RotateCcwIcon, ServerCrashIcon } from "lucide-react";
import { useTransition } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export type ErrorStateProps = {
  /** What happened, in plain words. */
  title?: string;
  /** How to fix it. */
  description?: string;
  requestId?: string;
  onRetry?: () => void | Promise<void>;
  retryLabel?: string;
};

export function ErrorState({
  title = "We couldn't load this page",
  description = "The server didn't respond. Check your connection, then try again. If it keeps happening, share the reference below with your camp admin.",
  requestId,
  onRetry,
  retryLabel = "Try again",
}: ErrorStateProps) {
  const [pending, startTransition] = useTransition();
  return (
    <Alert variant="destructive" className="bg-destructive-soft">
      <ServerCrashIcon aria-hidden />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="space-y-3">
        <p className="text-foreground">{description}</p>
        {requestId ? <p className="tabular text-muted-foreground">Reference {requestId}</p> : null}
        {onRetry ? (
          <Button variant="outline" size="sm" disabled={pending} onClick={() => startTransition(async () => onRetry())}>
            {pending ? <Spinner /> : <RotateCcwIcon aria-hidden />}
            {retryLabel}
          </Button>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}
