"use client";

import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckboxField, TextareaField } from "@/components/forms/fields";
import { RadioCardField } from "@/components/forms/fields-choice";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { reportSchema, type ReportFormValues } from "../schemas";

const categories = [
  { value: "spam", title: "Spam" },
  { value: "harassment", title: "Harassment or bullying" },
  { value: "inappropriate", title: "Inappropriate content" },
  { value: "safety", title: "Safety concern involving a child" },
  { value: "other", title: "Other" },
];

/** Safeguarding report for a message, member, conversation or group (MSG rule 8, GRP rule 13). */
export function ChatReportDialog({
  open,
  onOpenChange,
  subject,
  allowContext,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subject: string;
  allowContext: boolean;
  onSubmit: (values: ReportFormValues) => Promise<boolean>;
}) {
  const form = useForm<ReportFormValues>({ resolver: zodResolver(reportSchema), defaultValues: { category: undefined, details: "", includeContext: false } });
  const [pending, setPending] = useState(false);
  const category = useWatch({ control: form.control, name: "category" });

  useEffect(() => {
    if (!open) form.reset({ category: undefined, details: "", includeContext: false });
  }, [open, form]);

  const submit = form.handleSubmit(async (values) => {
    setPending(true);
    try {
      if (await onSubmit(values)) onOpenChange(false);
    } finally {
      setPending(false);
    }
  });

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Report this ${subject}`}
      description="Reports are private. The person you report isn't told."
      footer={
        <>
          <Button variant="outline" className="h-11" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <SubmitButton form="chat-report" type="submit" className="h-11" pending={pending}>
            Send report
          </SubmitButton>
        </>
      }
    >
      <form id="chat-report" noValidate onSubmit={submit}>
        <FieldGroup>
          <RadioCardField name="category" control={form.control} label="What's wrong?" options={categories} />
          {category === "safety" ? (
            <Alert variant="destructive">
              <AlertDescription>If a child is in immediate danger, call local emergency services now.</AlertDescription>
            </Alert>
          ) : null}
          <TextareaField name="details" control={form.control} label="Details" description="Required for Other and child safety." rows={3} />
          {allowContext ? <CheckboxField name="includeContext" control={form.control} label="Include the 10 messages before it" /> : null}
        </FieldGroup>
      </form>
    </ResponsiveDialog>
  );
}
