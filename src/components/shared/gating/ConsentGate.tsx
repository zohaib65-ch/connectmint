"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";

export type ConsentGateProps = {
  consentKey: string;
  given: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  /** Persists consent on the server; resolves when stored. */
  onConsent: (consentKey: string) => Promise<void>;
  children: ReactNode;
};

/** Asks for consent before recording, transcription, group AI summaries, location ETA or event consent forms. */
export function ConsentGate({ consentKey, given, title, description, confirmLabel, onConsent, children }: ConsentGateProps) {
  const [checked, setChecked] = useState(false);
  const [done, setDone] = useState(given);
  const [pending, startTransition] = useTransition();
  if (done) return <>{children}</>;
  const id = `consent-${consentKey}`;
  return (
    <div className="space-y-4 rounded-card border bg-card p-4 shadow-card">
      <div className="space-y-1">
        <h3 className="text-base">{title}</h3>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <Field orientation="horizontal">
        <Checkbox id={id} checked={checked} onCheckedChange={(v) => setChecked(Boolean(v))} aria-labelledby={`${id}-label`} />
        <FieldContent>
          <FieldLabel id={`${id}-label`} htmlFor={id}>
            I agree
          </FieldLabel>
          <FieldDescription>You can withdraw consent at any time in My account.</FieldDescription>
        </FieldContent>
      </Field>
      <Button
        disabled={!checked || pending}
        aria-busy={pending}
        onClick={() =>
          startTransition(async () => {
            await onConsent(consentKey);
            setDone(true);
          })
        }
      >
        {pending ? <Spinner aria-hidden /> : null}
        {confirmLabel}
      </Button>
    </div>
  );
}
