"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { DateField } from "@/components/forms/fields-advanced";
import { SelectField, SwitchField, TextField } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { FinanceSettings, SchoolProfile } from "@/lib/api/domains/setup/types";
import { saveFinanceAction, saveSchoolAction } from "../actions";
import { financeSchema, grades, schoolSchema, type FinanceValues, type SchoolValues } from "../schemas";

const gradeOptions = grades.map((g) => ({ value: g, label: g }));
const OFFLINE = "You're offline. Connect to save your camp structure.";

function Problem({ text }: { text: string | null }) {
  return text ? (
    <Alert variant="destructive">
      <AlertDescription className="text-foreground">{text}</AlertDescription>
    </Alert>
  ) : null;
}

/** Schools repeater (up to 10) and term dates. Reports unsaved changes so Continue can ask first. */
export function SchoolInfoForm({
  campId,
  slug,
  school,
  onDirtyChange,
}: {
  campId: string;
  slug: string;
  school: SchoolProfile;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const router = useRouter();
  const online = useOnline();
  const [pending, startTransition] = useTransition();
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm<SchoolValues>({
    resolver: zodResolver(schoolSchema),
    defaultValues: {
      schools: school.schools.map((s) => ({ ...s, contactEmail: s.contactEmail ?? "", website: s.website ?? "" })),
      termStart: school.term?.startDate ?? "",
      termEnd: school.term?.endDate ?? "",
    },
    mode: "onTouched",
  });
  const rows = useFieldArray({ control: form.control, name: "schools" });
  const dirty = form.formState.isDirty;
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  const submit = form.handleSubmit((values) =>
    startTransition(async () => {
      setProblem(null);
      const result = await saveSchoolAction(campId, slug, values, school.version);
      if (result.ok) {
        toast.add({ title: "School info saved", type: "success" });
        form.reset(values);
        router.refresh();
        return;
      }
      const p = result.problem;
      if (p.status === 412) {
        setProblem("Another admin changed this while you were editing. Review the latest version and save again.");
        router.refresh();
      } else if (p.status === 422) setProblem(applyServerErrors(form, p).join(" ") || null);
      else setProblem(p.detail ?? "We couldn't save school info. Try again.");
    }),
  );

  return (
    <form noValidate onSubmit={submit} className="space-y-6">
      <Problem text={problem} />
      {rows.fields.length === 0 ? (
        <p className="text-sm text-muted-foreground">No schools added yet. Add the schools your residents&apos; children attend.</p>
      ) : null}
      {rows.fields.map((row, i) => (
        <FieldSet key={row.id} className="rounded-card border p-4">
          <FieldLegend variant="label">School {i + 1}</FieldLegend>
          <FieldGroup>
            <TextField name={`schools.${i}.name`} control={form.control} label="School name" />
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField name={`schools.${i}.gradeFrom`} control={form.control} label="Grades from" options={gradeOptions} />
              <SelectField name={`schools.${i}.gradeTo`} control={form.control} label="Grades to" options={gradeOptions} />
            </div>
            <TextField name={`schools.${i}.contactEmail`} control={form.control} label="School contact email (optional)" type="email" />
            <TextField name={`schools.${i}.website`} control={form.control} label="School website (optional)" type="url" />
            <Button type="button" variant="ghost" className="min-h-11 w-fit" onClick={() => rows.remove(i)}>
              <Trash2Icon aria-hidden />
              Remove school {i + 1}
            </Button>
          </FieldGroup>
        </FieldSet>
      ))}
      {rows.fields.length < 10 ? (
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() => rows.append({ name: "", gradeFrom: "", gradeTo: "", contactEmail: "", website: "" })}
        >
          <PlusIcon aria-hidden />
          Add school
        </Button>
      ) : null}
      <FieldSet>
        <FieldLegend variant="label">Term dates (optional)</FieldLegend>
        <div className="grid gap-4 sm:grid-cols-2">
          <DateField name="termStart" control={form.control} label="Term starts" />
          <DateField name="termEnd" control={form.control} label="Term ends" />
        </div>
      </FieldSet>
      <SubmitButton pending={pending} className="min-h-11" disabledReason={online ? undefined : OFFLINE}>
        Save school info
      </SubmitButton>
    </form>
  );
}

/** First fiscal year (only when none exists) and approval policy switches. */
export function FinanceSetupForm({
  campId,
  slug,
  finance,
  onDirtyChange,
}: {
  campId: string;
  slug: string;
  finance: FinanceSettings;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const router = useRouter();
  const online = useOnline();
  const [pending, startTransition] = useTransition();
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm<FinanceValues>({
    resolver: zodResolver(financeSchema),
    defaultValues: {
      hasFiscalYear: Boolean(finance.fiscalYear),
      fiscalStart: finance.fiscalYear?.startDate ?? "",
      fiscalEnd: finance.fiscalYear?.endDate ?? "",
      prohibitSelfApproval: finance.prohibitSelfApproval,
      requireReceipts: finance.requireReceipts,
    },
    mode: "onTouched",
  });
  const dirty = form.formState.isDirty;
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  const prohibit = useWatch({ control: form.control, name: "prohibitSelfApproval" });

  const save = (values: FinanceValues) =>
    new Promise<void>((resolve) =>
      startTransition(async () => {
        setProblem(null);
        const result = await saveFinanceAction(campId, slug, values, finance.version);
        resolve();
        if (result.ok) {
          toast.add({ title: "Finance settings saved", type: "success" });
          form.reset({ ...values, hasFiscalYear: Boolean(result.data.fiscalYear) });
          router.refresh();
          return;
        }
        const p = result.problem;
        if (p.status === 412) {
          setProblem("Another admin changed this while you were editing. Review the latest version and save again.");
          router.refresh();
        } else if (p.status === 422) setProblem(applyServerErrors(form, p).join(" ") || null);
        else setProblem(p.detail ?? "We couldn't save finance settings. Try again.");
      }),
    );
  const weakening = !prohibit && finance.prohibitSelfApproval;
  const submit = form.handleSubmit(save);

  return (
    <form noValidate onSubmit={weakening ? (e) => e.preventDefault() : submit} className="space-y-6">
      <Problem text={problem} />
      <FieldSet>
        <FieldLegend variant="label">First fiscal year</FieldLegend>
        {finance.fiscalYear ? (
          <p className="text-sm text-muted-foreground">
            Set: {finance.fiscalYear.startDate} to {finance.fiscalYear.endDate}. Change later fiscal years in Finance.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <DateField name="fiscalStart" control={form.control} label="Fiscal year starts" />
            <DateField name="fiscalEnd" control={form.control} label="Fiscal year ends" />
          </div>
        )}
      </FieldSet>
      <FieldGroup>
        <SwitchField name="prohibitSelfApproval" control={form.control} label="Prohibit self-approval" />
        <SwitchField name="requireReceipts" control={form.control} label="Require receipts for reimbursements" />
      </FieldGroup>
      {weakening ? (
        <ConfirmDialog
          trigger={
            <Button type="button" className="min-h-11" disabled={!online || pending}>
              Save finance settings
            </Button>
          }
          title="Allow people to approve their own requests?"
          description="This weakens financial controls."
          confirmLabel="Allow and save"
          onConfirm={async () => {
            let ok = false;
            await form.handleSubmit(async (v) => {
              ok = true;
              await save(v);
            })();
            return ok;
          }}
        />
      ) : (
        <SubmitButton pending={pending} className="min-h-11" disabledReason={online ? undefined : OFFLINE}>
          Save finance settings
        </SubmitButton>
      )}
    </form>
  );
}
