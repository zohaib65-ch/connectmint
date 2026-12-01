"use client";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { clock } from "../hooks/use-cooldown";

/** Text button with a cooldown countdown ("Send a new code in 0:42"). The parent owns the cooldown. */
export function ResendCodeButton({
  label,
  waitingLabel,
  remaining,
  pending,
  disabled,
  onClick,
}: {
  label: string;
  /** Prefix shown during the cooldown, followed by m:ss. */
  waitingLabel: string;
  remaining: number;
  pending: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  const waiting = remaining > 0;
  return (
    <Button
      type="button"
      variant="link"
      className="min-h-11 px-0"
      disabled={waiting || pending || disabled}
      aria-busy={pending}
      onClick={onClick}
    >
      {pending ? <Spinner aria-hidden /> : null}
      {waiting ? (
        <span>
          {waitingLabel} <span className="tabular">{clock(remaining)}</span>
        </span>
      ) : (
        label
      )}
    </Button>
  );
}
