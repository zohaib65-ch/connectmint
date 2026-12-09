"use client";

import { useId, useState, useTransition } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  /** Moderator removals need a reason (5–500 characters). */
  askReason?: boolean;
  /** Return false to keep the dialog open. */
  onConfirm: (reason?: string) => Promise<boolean | void>;
};

/** A controlled confirm, opened from item menus (ConfirmDialog needs a trigger element). */
export function ConfirmAction({ open, onOpenChange, title, description, confirmLabel, destructive, askReason, onConfirm }: Props) {
  const [pending, startTransition] = useTransition();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const id = useId();

  const confirm = () => {
    if (askReason && reason.trim().length < 5) {
      setError("Give a reason of at least 5 characters.");
      document.getElementById(id)?.focus();
      return;
    }
    startTransition(async () => {
      const done = await onConfirm(askReason ? reason.trim() : undefined);
      if (done !== false) {
        setReason("");
        setError(null);
        onOpenChange(false);
      }
    });
  };

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        if (!next) {
          setReason("");
          setError(null);
        }
        onOpenChange(next);
      }}
    >
      <AlertDialogContent className="rounded-overlay shadow-overlay">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-heading">{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {askReason ? (
          <Field data-invalid={Boolean(error)}>
            <FieldLabel htmlFor={id}>Reason</FieldLabel>
            <Textarea placeholder="Add a reason" id={id} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={Boolean(error)} />
            {error ? <FieldError>{error}</FieldError> : null}
          </Field>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11" disabled={pending}>
            Cancel
          </AlertDialogCancel>
          <Button
            variant={destructive ? "destructive" : "default"}
            className="h-11"
            onClick={confirm}
            disabled={pending}
            aria-busy={pending}
          >
            {pending ? <Spinner aria-hidden /> : null}
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
