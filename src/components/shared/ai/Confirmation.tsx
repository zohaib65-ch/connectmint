"use client";

// AI Elements Confirmation: something Connect AI offers to do, which runs only when the person presses the confirm
// button. Shows the category, what will happen, and afterwards the server's answer. Never optimistic.

import type { ReactNode } from "react";
import { CircleCheckIcon, CircleSlashIcon, ClockIcon, TriangleAlertIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

export type ConfirmationState = "pending" | "running" | "confirmed" | "declined" | "expired" | "failed";

export type ConfirmationProps = {
  title: string;
  category?: string;
  tone?: "default" | "destructive";
  children?: ReactNode;
  state: ConfirmationState;
  confirmLabel: string;
  doneText?: string;
  result?: { href: string; label: string };
  error?: string;
  onConfirm: () => void;
  onDecline: () => void;
  disabled?: boolean;
  disabledReason?: string;
};

export function Confirmation({
  title,
  category,
  tone = "default",
  children,
  state,
  confirmLabel,
  doneText,
  result,
  error,
  onConfirm,
  onDecline,
  disabled,
  disabledReason,
}: ConfirmationProps) {
  const open = state === "pending" || state === "running";
  return (
    <section
      aria-label={title}
      className={cn(
        "flex flex-col gap-3 rounded-card border bg-card p-4",
        tone === "destructive" && open && "border-l-4 border-l-destructive",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        {category ? (
          <Badge variant={tone === "destructive" ? "destructive" : "secondary"} className="rounded-control">
            {category}
          </Badge>
        ) : null}
        <p className="font-heading font-semibold">{title}</p>
      </div>
      {children}
      {open ? (
        <>
          {error ? (
            <p className="flex items-start gap-2 text-sm text-destructive" role="alert">
              <TriangleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              variant={tone === "destructive" ? "destructive" : "default"}
              disabled={disabled || state === "running"}
              aria-busy={state === "running"}
              onClick={onConfirm}
            >
              {state === "running" ? <Spinner aria-hidden /> : null}
              {confirmLabel}
            </Button>
            <Button variant="outline" disabled={disabled || state === "running"} onClick={onDecline}>
              Don&apos;t do this
            </Button>
          </div>
          {disabled && disabledReason ? <p className="text-sm text-muted-foreground">{disabledReason}</p> : null}
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-3 text-sm" role="status">
          {state === "confirmed" ? (
            <>
              <span className="flex items-center gap-2 font-medium text-success">
                <CircleCheckIcon aria-hidden className="size-4" />
                Done: {doneText}
              </span>
              {result ? (
                <ButtonLink href={result.href} variant="outline" size="sm">
                  {result.label}
                </ButtonLink>
              ) : null}
            </>
          ) : state === "declined" ? (
            <span className="flex items-center gap-2 text-muted-foreground">
              <CircleSlashIcon aria-hidden className="size-4" />
              Not done. Nothing was changed.
            </span>
          ) : state === "expired" ? (
            <span className="flex items-center gap-2 text-muted-foreground">
              <ClockIcon aria-hidden className="size-4" />
              This suggestion expired. Ask again to get a fresh one.
            </span>
          ) : (
            <span className="flex items-start gap-2 text-destructive">
              <TriangleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
              {error ?? "This didn't work. Nothing was changed."}
            </span>
          )}
        </div>
      )}
    </section>
  );
}
