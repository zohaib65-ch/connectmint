"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { DateField } from "@/components/forms/fields-advanced";
import { ComboboxField, RadioCardField } from "@/components/forms/fields-choice";
import { SelectField, TextareaField, TextField } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { PlannedCommittee } from "@/lib/api/domains/setup/types";
import type { Problem } from "@/lib/api/problem";
import { addFacilityAction, addPolicyAction } from "../actions";
import {
  committeeSchema,
  committeeTypes,
  facilitySchema,
  facilityTypes,
  policyCategories,
  policySchema,
  type CommitteeValues,
  type FacilityValues,
  type PolicyValues,
} from "../schemas";

const OFFLINE = "Connect to save your camp structure.";

function DialogActions({ formId, pending, label, onCancel }: { formId: string; pending: boolean; label: string; onCancel: () => void }) {
  const online = useOnline();
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Button type="button" variant="ghost" className="min-h-11" onClick={onCancel}>
        Cancel
      </Button>
      <SubmitButton form={formId} pending={pending} className="min-h-11" disabledReason={online ? undefined : `You're offline. ${OFFLINE}`}>
        {label}
      </SubmitButton>
    </div>
  );
}

export function FacilityDialog({
  open,
  onOpenChange,
  campId,
  slug,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  campId: string;
  slug: string;
  onSaved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [extra, setExtra] = useState<string | null>(null);
  const form = useForm<FacilityValues>({
    resolver: zodResolver(facilitySchema),
    defaultValues: { name: "", type: undefined, capacity: "" },
    mode: "onTouched",
  });
  const submit = form.handleSubmit((values) =>
    startTransition(async () => {
      setExtra(null);
      const result = await addFacilityAction(campId, slug, values);
      if (result.ok) {
        toast.add({ title: "Facility added", type: "success" });
        form.reset();
        onOpenChange(false);
        onSaved();
        return;
      }
      const p = result.problem;
      if (p.code === "name_taken") form.setError("name", { type: "server", message: "Another facility already uses this name." });
      else if (p.status === 422) setExtra(applyServerErrors(form, p).join(" ") || null);
      else setExtra(p.detail ?? "We couldn't add the facility. Try again.");
    }),
  );
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Add facility"
      description="It stays closed to bookings until you set hours and rules in Facilities."
      footer={<DialogActions formId="facility-form" pending={pending} label="Add facility" onCancel={() => onOpenChange(false)} />}
    >
      <form id="facility-form" noValidate onSubmit={submit} className="space-y-4">
        {extra ? (
          <Alert variant="destructive">
            <AlertDescription className="text-foreground">{extra}</AlertDescription>
          </Alert>
        ) : null}
        <FieldGroup>
          <TextField name="name" control={form.control} label="Facility name" />
          <SelectField name="type" control={form.control} label="Facility type" options={[...facilityTypes]} />
          <TextField name="capacity" control={form.control} label="Capacity" inputMode="numeric" description="Most people at one time." />
        </FieldGroup>
      </form>
    </ResponsiveDialog>
  );
}

export function CommitteeDialog({
  open,
  onOpenChange,
  title,
  initial,
  existing,
  pending,
  problem,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  initial: PlannedCommittee | null;
  /** Other planned names, for the unique-in-list rule. */
  existing: string[];
  pending: boolean;
  problem: Problem | null;
  onSubmit: (values: CommitteeValues) => void;
}) {
  const form = useForm<CommitteeValues>({
    resolver: zodResolver(
      committeeSchema.refine((v) => !existing.includes(v.name.trim().toLowerCase()), {
        path: ["name"],
        message: "You've already added a committee with this name.",
      }),
    ),
    defaultValues: initial ?? { name: "", type: undefined, visibility: "public" },
    mode: "onTouched",
  });
  useEffect(() => {
    if (open) form.reset(initial ?? { name: "", type: undefined as unknown as CommitteeValues["type"], visibility: "public" });
  }, [open, initial, form]);
  useEffect(() => {
    if (problem?.status === 422) applyServerErrors(form, problem);
  }, [problem, form]);
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description="Each committee needs a resident as chair, so you'll create it after residents join."
      footer={<DialogActions formId="committee-form" pending={pending} label="Save committee" onCancel={() => onOpenChange(false)} />}
    >
      <form id="committee-form" noValidate onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        {problem && problem.status !== 422 ? (
          <Alert variant="destructive">
            <AlertDescription className="text-foreground">
              {problem.detail ?? "We couldn't save the committee. Try again."}
            </AlertDescription>
          </Alert>
        ) : null}
        <FieldGroup>
          <TextField name="name" control={form.control} label="Committee name" />
          <ComboboxField
            name="type"
            control={form.control}
            label="Committee type"
            options={[...committeeTypes]}
            placeholder="Search types"
          />
          <RadioCardField
            name="visibility"
            control={form.control}
            label="Visibility"
            options={[
              { value: "public", title: "Public", description: "Anyone in the camp can see members and join." },
              { value: "private", title: "Private", description: "Only members see the workspace; others ask to join." },
            ]}
          />
        </FieldGroup>
      </form>
    </ResponsiveDialog>
  );
}

export function PolicyDialog({
  open,
  onOpenChange,
  campId,
  slug,
  customAllowed,
  billingHref,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  campId: string;
  slug: string;
  customAllowed: boolean;
  billingHref: string;
  onSaved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [extra, setExtra] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const form = useForm<PolicyValues>({
    resolver: zodResolver(policySchema),
    defaultValues: { title: "", category: undefined, effectiveDate: "", body: "" },
    mode: "onTouched",
  });
  const category = useWatch({ control: form.control, name: "category" });
  const showGate = category === "custom" && (!customAllowed || locked);
  const submit = form.handleSubmit((values) =>
    startTransition(async () => {
      setExtra(null);
      const result = await addPolicyAction(campId, slug, values);
      if (result.ok) {
        toast.add({ title: "Policy added", type: "success" });
        form.reset();
        onOpenChange(false);
        onSaved();
        return;
      }
      const p = result.problem;
      if (p.status === 423) setLocked(true);
      else if (p.status === 422) setExtra(applyServerErrors(form, p).join(" ") || null);
      else setExtra(p.detail ?? "We couldn't add the policy. Try again.");
    }),
  );
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Add policy"
      description="Policies stay as drafts until you publish them in Policies."
      footer={<DialogActions formId="policy-form" pending={pending} label="Add policy" onCancel={() => onOpenChange(false)} />}
    >
      <form id="policy-form" noValidate onSubmit={submit} className="space-y-4">
        {extra ? (
          <Alert variant="destructive">
            <AlertDescription className="text-foreground">{extra}</AlertDescription>
          </Alert>
        ) : null}
        <FieldGroup>
          <TextField name="title" control={form.control} label="Policy title" />
          <SelectField name="category" control={form.control} label="Category" options={[...policyCategories]} />
          {showGate ? (
            <Alert>
              <AlertDescription className="text-foreground">
                Custom policy categories are included in Enterprise. Choose a standard category, or{" "}
                <a href={billingHref} className="text-[var(--spruce)] underline underline-offset-4">
                  change your plan
                </a>
                .
              </AlertDescription>
            </Alert>
          ) : null}
          <DateField name="effectiveDate" control={form.control} label="Effective date" />
          <TextareaField name="body" control={form.control} label="Policy text" rows={6} />
        </FieldGroup>
      </form>
    </ResponsiveDialog>
  );
}
