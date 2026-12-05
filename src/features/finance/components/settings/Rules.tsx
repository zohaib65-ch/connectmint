"use client";

// FIN-12 Approval rules: policy switches (Save policy; turning off self-approval prohibition asks first), gap alerts
// from the API, the ordered rule list (Move up / Move down / Edit / Archive) and ApprovalRuleEditor.

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon, WorkflowIcon } from "lucide-react";
import { useId, useState } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { SelectField, SwitchField, TextField } from "@/components/forms/fields";
import { MoneyField } from "@/components/forms/fields-advanced";
import { ComboboxField } from "@/components/forms/fields-choice";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { MetaList } from "@/components/shared/display/MetaList";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { toast } from "@/components/ui/toast";
import type { ApprovalRule, ApproverRole, FinanceSettings, RequestType, RuleGap } from "@/lib/api/domains/finance/types";
import { archiveRuleAction, createRuleAction, updateRuleAction, updateSettingsAction } from "../../actions";
import { approverRoleLabels, formatMoney, requestTypeLabels } from "../../labels";
import { problemText, UnmappedAlert, useIdemKey } from "../dashboard/common";

type Committee = { id: string; name: string };

const ROLE_OPTIONS = (Object.keys(approverRoleLabels) as ApproverRole[]).map((r) => ({
  value: r,
  label: r === "coordinator" ? "Coordinator with approval rights" : approverRoleLabels[r],
}));

const stepsText = (rule: ApprovalRule) =>
  rule.steps
    .map((s, i) => {
      const role = approverRoleLabels[s.approverRole];
      const label = i === 0 ? role : role.charAt(0).toLowerCase() + role.slice(1);
      return s.required > 1 ? `${label} (${s.required} approvals)` : label;
    })
    .join(", then ");

const bandText = (rule: ApprovalRule) =>
  rule.maxAmount ? `${formatMoney(rule.minAmount)} up to ${formatMoney(rule.maxAmount)}` : `${formatMoney(rule.minAmount)} and above`;

// ---------------------------------------------------------------------------------------------------------------

function PolicyCard({ campId, settings }: { campId: string; settings: FinanceSettings }) {
  const router = useRouter();
  const { key, renew } = useIdemKey();
  const [alert, setAlert] = useState<string | null>(null);
  const schema = z.object({ prohibitSelfApproval: z.boolean(), requireReceiptsForReimbursement: z.boolean() });
  type V = z.input<typeof schema>;
  const form = useForm<V>({ resolver: zodResolver(schema), defaultValues: settings.policy });
  const prohibit = useWatch({ control: form.control, name: "prohibitSelfApproval" });
  const weakening = settings.policy.prohibitSelfApproval && !prohibit;
  const save = async (): Promise<boolean> => {
    setAlert(null);
    const v = form.getValues();
    const res = await updateSettingsAction(campId, { policy: v }, settings.version, key);
    if (res.ok) {
      renew();
      toast.add({ title: "Policy saved", type: "success" });
      router.refresh();
      return true;
    }
    if (res.problem.status === 412 || res.problem.code === "version_mismatch") {
      setAlert("Someone else changed these settings. The latest values are shown; review and save again.");
      router.refresh();
      return true;
    }
    setAlert(problemText(res.problem));
    return true;
  };
  const submit = form.handleSubmit(async () => void (await save()));
  return (
    <SectionCard title="Policy">
      <form noValidate onSubmit={submit} className="flex max-w-xl flex-col gap-4">
        <SwitchField
          name="prohibitSelfApproval"
          control={form.control}
          label="Prohibit self-approval"
          description="People can't approve, pay or reverse their own requests."
        />
        <SwitchField
          name="requireReceiptsForReimbursement"
          control={form.control}
          label="Require receipts for reimbursements"
          description="A reimbursement needs at least one receipt before it can be submitted."
        />
        <UnmappedAlert text={alert} />
        <div>
          {weakening ? (
            <ConfirmDialog
              trigger={<Button className="h-11">Save policy</Button>}
              title="Allow people to approve their own requests?"
              description="This weakens financial controls."
              confirmLabel="Save policy"
              tone="destructive"
              onConfirm={save}
            />
          ) : (
            <SubmitButton className="h-11" pending={form.formState.isSubmitting}>
              Save policy
            </SubmitButton>
          )}
        </div>
      </form>
    </SectionCard>
  );
}

// ---------------------------------------------------------------------------------------------------------------

export function RulesPanel({
  campId,
  settings,
  rules,
  gaps,
  committees,
}: {
  campId: string;
  settings: FinanceSettings;
  rules: ApprovalRule[];
  gaps: RuleGap[];
  committees: Committee[];
}) {
  const router = useRouter();
  const move = useIdemKey();
  const [editing, setEditing] = useState<ApprovalRule | "new" | null>(null);
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const sorted = [...rules].sort((a, b) => a.position - b.position);
  const committeeName = (id?: string) => committees.find((c) => c.id === id)?.name ?? "a committee";

  const reorder = async (rule: ApprovalRule, delta: number) => {
    setBusy(rule.id);
    setAlert(null);
    const res = await updateRuleAction(campId, rule.id, { position: rule.position + delta }, rule.version, move.key);
    move.renew();
    setBusy(null);
    if (!res.ok) setAlert(res.problem.status === 412 ? "Someone else changed this rule. The latest order is shown." : problemText(res.problem));
    router.refresh();
  };
  const archive = async (rule: ApprovalRule) => {
    const res = await archiveRuleAction(campId, rule.id, crypto.randomUUID());
    if (res.ok) toast.add({ title: "Approval rule archived", type: "success" });
    else setAlert(problemText(res.problem));
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-6">
      <PolicyCard campId={campId} settings={settings} />
      <section aria-labelledby="rules-heading" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="rules-heading" className="text-lg font-semibold">
            Approval rules
          </h2>
          <Button className="h-11" onClick={() => setEditing("new")}>
            <PlusIcon aria-hidden /> Add rule
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">Rules are checked in order. Changes apply to requests submitted after saving; requests already in review keep their route.</p>
        {gaps.map((g, i) => (
          <Alert key={i}>
            <AlertDescription>
              {g.committeeId ? `Requests from ${committeeName(g.committeeId)}` : `${requestTypeLabels[g.type]}s`} over {formatMoney(g.fromAmount)} have no matching rule and go
              to finance officers.
            </AlertDescription>
          </Alert>
        ))}
        {alert ? (
          <Alert variant="destructive" className="bg-destructive-soft">
            <AlertDescription className="text-foreground">{alert}</AlertDescription>
          </Alert>
        ) : null}
        {sorted.length === 0 ? (
          <EmptyState
            icon={WorkflowIcon}
            title="No approval rules"
            description="Approval rules decide who approves each request. Without rules, every request goes to finance officers."
            action={
              <Button className="h-11" onClick={() => setEditing("new")}>
                Add rule
              </Button>
            }
          />
        ) : (
          <ItemGroup>
            {sorted.map((rule, i) => (
              <Item key={rule.id} variant="outline" className="items-start">
                <ItemContent className="min-w-0">
                  <ItemTitle>
                    {i + 1}. {rule.name}
                  </ItemTitle>
                  <ItemDescription className="line-clamp-none">{stepsText(rule)}</ItemDescription>
                  <MetaList
                    className="mt-1"
                    items={[
                      { label: "Applies to", value: rule.appliesTo.map((t) => requestTypeLabels[t]).join(", ") },
                      { label: "Committees", value: rule.committeeIds.length ? rule.committeeIds.map((id) => committeeName(id)).join(", ") : "All committees" },
                      { label: "Amount", value: bandText(rule) },
                    ]}
                  />
                </ItemContent>
                <ItemActions className="flex-wrap">
                  <Button variant="ghost" size="icon" className="size-11" aria-label={`Move ${rule.name} up`} disabled={i === 0 || !!busy} onClick={() => reorder(rule, -1)}>
                    <ArrowUpIcon aria-hidden />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-11"
                    aria-label={`Move ${rule.name} down`}
                    disabled={i === sorted.length - 1 || !!busy}
                    onClick={() => reorder(rule, 1)}
                  >
                    <ArrowDownIcon aria-hidden />
                  </Button>
                  <Button variant="outline" className="h-11" onClick={() => setEditing(rule)}>
                    Edit
                  </Button>
                  <ConfirmDialog
                    trigger={
                      <Button variant="ghost" size="icon" className="size-11" aria-label={`Archive ${rule.name}`}>
                        <Trash2Icon aria-hidden />
                      </Button>
                    }
                    title={`Archive "${rule.name}"?`}
                    description="Requests submitted after this follow the remaining rules. Requests already in review keep their route."
                    confirmLabel="Archive rule"
                    tone="destructive"
                    onConfirm={() => archive(rule)}
                  />
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        )}
      </section>
      {editing ? (
        <RuleEditor campId={campId} base={settings.baseCurrency} committees={committees} rule={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------

type RuleForm = {
  name: string;
  appliesTo: RequestType[];
  committeeIds: string[];
  minAmount: number | null;
  maxAmount: number | null;
  steps: { approverRole: string; required: string }[];
};

function RuleEditor({ campId, base, committees, rule, onClose }: { campId: string; base: string; committees: Committee[]; rule: ApprovalRule | null; onClose: () => void }) {
  const router = useRouter();
  const formId = useId();
  const { key, renew } = useIdemKey();
  const [alert, setAlert] = useState<string | null>(null);
  const schema = z
    .object({
      name: z.string().trim().min(3, "Name the rule.").max(80, "Name the rule."),
      appliesTo: z.array(z.enum(["spending", "reimbursement"])).min(1, "Choose at least one request type."),
      committeeIds: z.array(z.string()),
      minAmount: z.number().int().nullable().refine((v) => v !== null && v >= 0, "Enter 0 or more."),
      maxAmount: z.number().int().nullable(),
      steps: z
        .array(
          z.object({
            approverRole: z.string().min(1, "Choose who approves."),
            required: z.string().regex(/^[1-3]$/, "Each step needs 1 to 3 approvals."),
          }),
        )
        .min(1, "Add at least one approval step.")
        .max(4, "Use up to 4 steps."),
    })
    .superRefine((v, c) => {
      if (v.maxAmount !== null && v.minAmount !== null && v.maxAmount <= v.minAmount)
        c.addIssue({ code: "custom", path: ["maxAmount"], message: "The maximum must be more than the minimum." });
    });
  const form = useForm<RuleForm>({
    resolver: zodResolver(schema) as never,
    defaultValues: rule
      ? {
          name: rule.name,
          appliesTo: rule.appliesTo,
          committeeIds: rule.committeeIds,
          minAmount: rule.minAmount.amountMinor,
          maxAmount: rule.maxAmount?.amountMinor ?? null,
          steps: rule.steps.map((s) => ({ approverRole: s.approverRole, required: String(s.required) })),
        }
      : { name: "", appliesTo: ["spending", "reimbursement"], committeeIds: [], minAmount: 0, maxAmount: null, steps: [{ approverRole: "finance_officer", required: "1" }] },
  });
  const steps = useFieldArray({ control: form.control, name: "steps" });
  const pending = form.formState.isSubmitting;
  const committeeName = (id?: string) => committees.find((c) => c.id === id)?.name ?? "the same committees";

  const submit = form.handleSubmit(async (v) => {
    setAlert(null);
    const input = {
      name: v.name.trim(),
      appliesTo: v.appliesTo,
      committeeIds: v.committeeIds,
      minAmount: { amountMinor: v.minAmount ?? 0, currency: base },
      ...(v.maxAmount !== null ? { maxAmount: { amountMinor: v.maxAmount, currency: base } } : {}),
      steps: v.steps.map((s) => ({ approverRole: s.approverRole as ApproverRole, required: Number(s.required) })),
    };
    const res = rule ? await updateRuleAction(campId, rule.id, input, rule.version, key) : await createRuleAction(campId, input, key);
    if (res.ok) {
      renew();
      toast.add({ title: "Approval rule saved", type: "success" });
      onClose();
      router.refresh();
      return;
    }
    const p = res.problem;
    if (p.code === "rule_overlap") {
      const clash = (p as { current?: ApprovalRule }).current;
      setAlert(`This overlaps '${clash?.name ?? "another rule"}' for ${clash?.committeeIds.length ? committeeName(clash.committeeIds[0]) : "all committees"}. Adjust the amount band.`);
      return;
    }
    if (p.status === 412) {
      onClose();
      toast.add({ title: "Rule changed", description: "Someone else changed this rule. The latest version is shown.", type: "error" });
      router.refresh();
      return;
    }
    const unmapped = applyServerErrors(form, p);
    setAlert(unmapped.length ? unmapped.join(" ") : null);
  });

  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && !pending && onClose()}
      title={rule ? `Edit ${rule.name}` : "Add approval rule"}
      description={`Amounts are in ${base}. Changes apply to requests submitted after saving.`}
      footer={
        <>
          <Button variant="outline" className="h-11" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <SubmitButton form={formId} className="h-11" pending={pending}>
            Save rule
          </SubmitButton>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextField name="name" control={form.control} label="Rule name" />
        <Controller
          name="appliesTo"
          control={form.control}
          render={({ field, fieldState }) => (
            <FieldSet data-invalid={fieldState.invalid}>
              <FieldLegend variant="label">Applies to</FieldLegend>
              {(["spending", "reimbursement"] as RequestType[]).map((t) => (
                <Field key={t} orientation="horizontal">
                  <Checkbox
                    id={`applies-${t}`}
                    checked={field.value.includes(t)}
                    aria-invalid={fieldState.invalid}
                    onCheckedChange={(on) => field.onChange(on ? [...field.value, t] : field.value.filter((x) => x !== t))}
                  />
                  <FieldLabel htmlFor={`applies-${t}`} className="font-normal">
                    {requestTypeLabels[t]}
                  </FieldLabel>
                </Field>
              ))}
              {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
            </FieldSet>
          )}
        />
        <ComboboxField
          name="committeeIds"
          control={form.control}
          label="Committees"
          multiple
          placeholder="All committees"
          description="Leave empty to apply to every committee."
          options={committees.map((c) => ({ value: c.id, label: c.name }))}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <MoneyField name="minAmount" control={form.control} label="Minimum amount" currency={base} />
          <MoneyField name="maxAmount" control={form.control} label="Maximum amount (optional)" currency={base} />
        </div>
        <FieldSet>
          <FieldLegend variant="label">Steps</FieldLegend>
          {steps.fields.map((s, i) => (
            <div key={s.id} className="grid grid-cols-[minmax(0,1fr)_96px_auto] items-start gap-2 rounded-card border p-3">
              <SelectField name={`steps.${i}.approverRole`} control={form.control} label={`Step ${i + 1} approver`} options={ROLE_OPTIONS} />
              <TextField name={`steps.${i}.required`} control={form.control} label="Approvals" inputMode="numeric" />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="mt-[1.625rem] size-11"
                aria-label={`Remove step ${i + 1}`}
                disabled={steps.fields.length === 1}
                onClick={() => steps.remove(i)}
              >
                <Trash2Icon aria-hidden />
              </Button>
            </div>
          ))}
          {form.formState.errors.steps?.root?.message || form.formState.errors.steps?.message ? (
            <FieldError>{form.formState.errors.steps?.root?.message ?? form.formState.errors.steps?.message}</FieldError>
          ) : null}
          <div>
            <Button type="button" variant="outline" className="h-11" disabled={steps.fields.length >= 4} onClick={() => steps.append({ approverRole: "", required: "1" })}>
              <PlusIcon aria-hidden /> Add step
            </Button>
          </div>
        </FieldSet>
        <UnmappedAlert text={alert} />
      </form>
    </ResponsiveDialog>
  );
}
