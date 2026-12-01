"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { PencilLineIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { SelectField, TextareaField, TextField } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import { CORRECTION_FIELDS } from "@/lib/api/domains/account/types";
import { correctionSchema, needsMember, needsValue, type CorrectionValues } from "../schemas";
import type { FormActionResult } from "../types";
import { FormAlert } from "./FormAlert";

const OFFLINE = "You're offline. Connect to request a correction.";
const DUPLICATE = "You already have an open request for this. Wait for your camp admin to review it.";
const empty: CorrectionValues = { field: "", memberId: "", requestedValue: "", note: "" };

export type CorrectionMember = { personId: string; name: string; isMe: boolean };

export type CorrectionRequestDialogProps = {
  campId: string;
  members: CorrectionMember[];
  /** The feature's own Server Action. The key is reused when the same attempt is retried. */
  action: (campId: string, values: CorrectionValues, idempotencyKey: string) => Promise<FormActionResult>;
  /** After "Correction requested": refresh (account) or continue to the next step (onboarding). */
  onSent: () => void;
  /** Controlled open state for a trigger the caller draws (ONB-01 "Something's not right"). Omit both to use the built-in "Request correction" button. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

/** ACC-05 / ONB-01: request a household correction; an admin reviews it in ADM-06. */
export function CorrectionRequestDialog({ campId, members, action, onSent, open: openProp, onOpenChange }: CorrectionRequestDialogProps) {
  const online = useOnline();
  const controlled = openProp !== undefined;
  const [openState, setOpenState] = useState(false);
  const open = controlled ? openProp : openState;
  const setOpen = (next: boolean) => (controlled ? onOpenChange?.(next) : setOpenState(next));
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<string[]>([]);
  const [key, setKey] = useState<string | null>(null);
  const form = useForm<CorrectionValues>({ resolver: zodResolver(correctionSchema), defaultValues: empty });
  const field = useWatch({ control: form.control, name: "field" });

  const reset = () => {
    form.reset(empty);
    setErrors([]);
    setKey(null);
  };
  const close = (next: boolean) => {
    if (pending) return;
    setOpen(next);
    if (!next) reset();
  };

  const onSubmit = (values: CorrectionValues) =>
    startTransition(async () => {
      setErrors([]);
      // Read the clock/crypto only in the handler, never while rendering.
      const attempt = key ?? crypto.randomUUID();
      setKey(attempt);
      const result = await action(campId, values, attempt);
      if (!result.ok) {
        if (result.problem.status === 409) {
          setKey(null);
          setErrors([DUPLICATE]);
          return;
        }
        setErrors(applyServerErrors(form, result.problem));
        return;
      }
      setOpen(false);
      reset();
      toast.add({ title: "Correction requested", type: "success" });
      onSent();
    });

  return (
    <>
      {controlled ? null : (
        <span className="inline-flex flex-col items-start gap-1">
          <Button onClick={() => setOpen(true)} disabled={!online}>
            <PencilLineIcon aria-hidden />
            Request correction
          </Button>
          {!online ? <span className="text-[13px] text-muted-foreground">{OFFLINE}</span> : null}
        </span>
      )}
      <ResponsiveDialog
        open={open}
        onOpenChange={close}
        title="Request a correction"
        description="Your camp admin reviews every request before anything changes."
      >
        <form id="correction-form" noValidate onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pb-2">
          <FormAlert messages={errors} />
          <FieldGroup>
            <SelectField
              name="field"
              control={form.control}
              label="What needs fixing"
              options={CORRECTION_FIELDS}
              placeholder="Choose one"
            />
            {needsMember(field) ? (
              <SelectField
                name="memberId"
                control={form.control}
                label="Member"
                options={members.map((m) => ({ value: m.personId, label: m.isMe ? `${m.name} (you)` : m.name }))}
                placeholder="Choose a person"
              />
            ) : null}
            {needsValue(field) ? <TextField name="requestedValue" control={form.control} label="Correct value" /> : null}
            <TextareaField
              name="note"
              control={form.control}
              label="Note for your camp admin"
              description={field === "other" ? "Required. Tell us what's wrong." : "Optional."}
              rows={3}
            />
          </FieldGroup>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" className="min-h-11" onClick={() => close(false)} disabled={pending}>
              Cancel
            </Button>
            <SubmitButton pending={pending} className="min-h-11" disabledReason={online ? undefined : OFFLINE}>
              Send request
            </SubmitButton>
          </div>
        </form>
      </ResponsiveDialog>
    </>
  );
}
