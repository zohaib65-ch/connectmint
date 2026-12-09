"use client";

import type { ReactNode } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useOnline } from "@/hooks/use-online";

export type SetupFooterProps = {
  backHref?: string;
  /** Step 2 can't be revisited once the camp exists: Back shows disabled. */
  backDisabled?: boolean;
  onSkip?: () => void;
  skipPending?: boolean;
  primaryLabel: string;
  /** Primary is a submit button for the surrounding form unless onPrimary is given. */
  onPrimary?: () => void;
  primaryPending?: boolean;
  primaryDisabledReason?: string;
  offlineReason: string;
  extra?: ReactNode;
};

/** Sticky Back / Skip for now / Continue bar for wizard steps (sticks to the bottom on mobile with safe-area padding). */
export function SetupFooter({
  backHref,
  backDisabled,
  onSkip,
  skipPending,
  primaryLabel,
  onPrimary,
  primaryPending = false,
  primaryDisabledReason,
  offlineReason,
  extra,
}: SetupFooterProps) {
  const online = useOnline();
  const busy = primaryPending || Boolean(skipPending);
  const reason = !online ? `You're offline. ${offlineReason}` : primaryDisabledReason;
  return (
    <div className="sticky -bottom-4 z-10 -mx-4 -mb-4 border-t bg-card/95 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur md:-bottom-6 md:-mx-6 md:-mb-6 md:px-6 md:pb-6">
      {reason ? <p className="mb-2 text-[13px] text-muted-foreground">{reason}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        {backHref && !backDisabled ? (
          <ButtonLink href={backHref} variant="ghost" className="min-h-11">
            Back
          </ButtonLink>
        ) : backDisabled ? (
          <Button type="button" variant="ghost" disabled className="min-h-11">
            Back
          </Button>
        ) : null}
        <span className="flex-1" />
        {extra}
        {onSkip ? (
          <Button type="button" variant="outline" className="min-h-11" onClick={onSkip} disabled={!online || busy} aria-busy={skipPending}>
            {skipPending ? <Spinner aria-hidden /> : null}
            Skip for now
          </Button>
        ) : null}
        <Button
          type={onPrimary ? "button" : "submit"}
          className="min-h-11"
          onClick={onPrimary}
          disabled={!online || busy || Boolean(primaryDisabledReason)}
          aria-busy={primaryPending}
        >
          {primaryPending ? <Spinner aria-hidden /> : null}
          {primaryLabel}
        </Button>
      </div>
    </div>
  );
}
