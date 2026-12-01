"use client";

import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export type SubmitButtonProps = ComponentProps<typeof Button> & {
  pending: boolean;
  /** Shown under the button when the action is blocked for now. */
  disabledReason?: string;
};

/** Shows a Spinner, sets aria-busy and blocks double submit while pending. */
export function SubmitButton({ pending, disabledReason, disabled, children, onClick, ...props }: SubmitButtonProps) {
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        type="submit"
        {...props}
        disabled={pending || disabled || Boolean(disabledReason)}
        aria-busy={pending}
        onClick={(event) => {
          if (pending) {
            event.preventDefault();
            return;
          }
          onClick?.(event);
        }}
      >
        {pending ? <Spinner aria-hidden /> : null}
        {children}
      </Button>
      {disabledReason ? <span className="text-[13px] text-muted-foreground">{disabledReason}</span> : null}
    </span>
  );
}
