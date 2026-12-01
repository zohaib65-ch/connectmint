"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { TextareaField } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { formatInZone } from "@/lib/format/date";
import { requestIntroductionAction } from "../actions";
import { introductionSchema } from "../schemas";

type Values = { note: string };

export function IntroductionDialog({
  open,
  onOpenChange,
  campId,
  personId,
  name,
  timeZone,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  campId: string;
  personId: string;
  name: string;
  timeZone: string;
  onDone: () => void;
}) {
  const formId = useId();
  const [alert, setAlert] = useState<string | null>(null);
  const form = useForm<Values>({ resolver: zodResolver(introductionSchema), defaultValues: { note: "" } });
  const note = useWatch({ control: form.control, name: "note" }) ?? "";
  const { reset } = form;
  const close = (next: boolean) => {
    if (!next) {
      reset();
      setAlert(null);
    }
    onOpenChange(next);
  };

  const submit = form.handleSubmit(async (values) => {
    setAlert(null);
    const res = await requestIntroductionAction({ campId, personId, note: values.note });
    if (res.ok) {
      toast.add({ title: "Introduction requested", type: "success" });
      close(false);
      onDone();
      return;
    }
    const p = res.problem;
    if (p.code === "duplicate") {
      close(false);
      onDone();
      return;
    }
    if (p.code === "cooldown") {
      const retry = (p as { retryAfter?: string }).retryAfter;
      setAlert(
        retry ? `You can ask again after ${formatInZone(`${retry}T12:00:00Z`, "date", timeZone)}.` : (p.detail ?? "Try again later."),
      );
      return;
    }
    const unmapped = applyServerErrors(form, p);
    if (unmapped.length) setAlert(unmapped.join(" "));
  });

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={close}
      title={`Ask to be introduced to ${name}`}
      description={`${name} will see your note and can accept or decline. Accepting starts a conversation.`}
      footer={
        <>
          <Button variant="outline" className="h-11" onClick={() => close(false)}>
            Cancel
          </Button>
          <SubmitButton form={formId} className="h-11" pending={form.formState.isSubmitting}>
            Send request
          </SubmitButton>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextareaField
          name="note"
          control={form.control}
          label="Note"
          description={<span className="tabular">{note.trim().length} of 300 characters</span>}
        />
        {alert ? (
          <Alert variant="destructive">
            <AlertDescription>{alert}</AlertDescription>
          </Alert>
        ) : null}
      </form>
    </ResponsiveDialog>
  );
}
