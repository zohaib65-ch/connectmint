"use client";

import { useEffect, useId } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ShieldAlertIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { SubmitButton } from "../../forms/SubmitButton";
import { ResponsiveDialog } from "../overlays/ResponsiveDialog";
import type { EmergencyContact } from "@/lib/api/domains/guide/types";
import { EmergencyContactsNote } from "../safety/EmergencyContactsNote";
import type { ReportCategory, ReportValues } from "./types";

export const reportCategories: { value: ReportCategory; label: string }[] = [
  { value: "spam", label: "Spam" },
  { value: "harassment", label: "Harassment" },
  { value: "inappropriate", label: "Inappropriate content" },
  { value: "misinformation", label: "False or misleading" },
  { value: "safety", label: "Safety concern involving a child" },
  { value: "other", label: "Something else" },
];

const schema = z
  .object({
    category: z
      .enum(["spam", "harassment", "inappropriate", "misinformation", "safety", "other"])
      .optional()
      .refine((v) => v !== undefined, { message: "Choose a reason" })
      .transform((v) => v as ReportCategory),
    details: z.string().trim().max(1000, "Keep it under 1000 characters"),
  })
  .refine((v) => v.category !== "other" || v.details.length > 0, { path: ["details"], message: "Tell us what's wrong" });

export type ReportDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: ReportValues) => Promise<void>;
  /** What is being reported, e.g. "post" or "message". */
  subject?: string;
  /** The camp's emergency contacts (GET …/guide/emergency-contacts). Empty shows neutral wording; never a hardcoded number. */
  emergencyContacts?: EmergencyContact[];
};

export function ReportDialog({ open, onOpenChange, onSubmit, subject = "post", emergencyContacts = [] }: ReportDialogProps) {
  const formId = useId();
  const form = useForm<z.input<typeof schema>, unknown, ReportValues>({
    resolver: zodResolver(schema),
    defaultValues: { category: undefined, details: "" },
  });
  const { reset } = form;
  const category = useWatch({ control: form.control, name: "category" });
  useEffect(() => {
    if (!open) reset();
  }, [open, reset]);

  const submit = form.handleSubmit(async (values) => {
    try {
      await onSubmit(values);
      toast.add({ title: "Report sent", description: "Thanks. The moderators will review it.", type: "success" });
      onOpenChange(false);
    } catch (error) {
      // Callers throw an Error with the server's message (for example 409 duplicate: "You've already reported this post.").
      const description = error instanceof Error && error.message ? error.message : "Check your connection and try again.";
      toast.add({ title: "Report not sent", description, type: "error" });
    }
  });

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Report this ${subject}`}
      description="Reports are private. The person won't know who reported them."
      footer={
        <>
          <Button variant="outline" className="h-11" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <SubmitButton form={formId} className="h-11" pending={form.formState.isSubmitting}>
            Send report
          </SubmitButton>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <Controller
          name="category"
          control={form.control}
          render={({ field, fieldState }) => (
            <FieldSet data-invalid={fieldState.invalid}>
              <FieldLegend variant="label">Reason</FieldLegend>
              <RadioGroup value={field.value ?? null} onValueChange={(v) => field.onChange(v)} aria-invalid={fieldState.invalid}>
                {reportCategories.map((option) => (
                  <Field key={option.value} orientation="horizontal">
                    <RadioGroupItem id={`${formId}-${option.value}`} value={option.value} aria-labelledby={`${formId}-${option.value}-label`} />
                    <FieldLabel id={`${formId}-${option.value}-label`} htmlFor={`${formId}-${option.value}`} className="font-normal">
                      {option.label}
                    </FieldLabel>
                  </Field>
                ))}
              </RadioGroup>
              {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
            </FieldSet>
          )}
        />
        {category === "safety" ? (
          <Alert className="bg-info-soft" role="note">
            <ShieldAlertIcon aria-hidden />
            <AlertDescription className="flex flex-col gap-2">
              <p>
                This report goes straight to the camp&apos;s safeguarding lead. If a child is in danger right now, get help straight away.
              </p>
              <EmergencyContactsNote contacts={emergencyContacts} />
            </AlertDescription>
          </Alert>
        ) : null}
        <Controller
          name="details"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={`${formId}-details`}>Details {category === "other" ? "" : "(optional)"}</FieldLabel>
              <Textarea placeholder="Tell us what’s wrong" {...field} id={`${formId}-details`} rows={4} aria-invalid={fieldState.invalid} />
              {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
            </Field>
          )}
        />
      </form>
    </ResponsiveDialog>
  );
}
