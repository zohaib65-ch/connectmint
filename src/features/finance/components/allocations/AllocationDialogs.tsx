"use client";

// FIN-06 dialogs: Add allocation, AdjustAllocationDialog, TransferDialog. Never optimistic (rule 8); every submit
// sends an Idempotency-Key and adjustments send the loaded version (If-Match). 409/412 close, alert and refetch.

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useId, useState, type ReactNode } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { SelectField, TextareaField, TextField } from "@/components/forms/fields";
import { MoneyField } from "@/components/forms/fields-advanced";
import { ComboboxField, ToggleGroupField } from "@/components/forms/fields-choice";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { MetaList } from "@/components/shared/display/MetaList";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { Allocation } from "@/lib/api/domains/finance/types";
import type { Problem } from "@/lib/api/problem";
import { adjustAllocationAction, createAllocationAction, transferFundsAction } from "../../actions";
import { formatMoney } from "../../labels";
import { problemText, UnmappedAlert, useIdemKey } from "../dashboard/common";

export type AllocCtx = { campId: string; fiscalYearId: string; baseCurrency: string };
type Conflict = (message: string) => void;

const amountMinor = (message: string) =>
  z
    .number({ error: message })
    .int(message)
    .nullable()
    .refine((v) => v !== null, message);
const reason = z.string().trim().min(5, "Give a reason. It's kept in the audit history.").max(500, "Give a reason. It's kept in the audit history.");

function Shell({
  title,
  description,
  onClose,
  formId,
  pending,
  submitLabel,
  children,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  formId: string;
  pending: boolean;
  submitLabel: string;
  children: ReactNode;
}) {
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && !pending && onClose()}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="outline" className="h-11" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <SubmitButton form={formId} className="h-11" pending={pending}>
            {submitLabel}
          </SubmitButton>
        </>
      }
    >
      {children}
    </ResponsiveDialog>
  );
}

/** Shared answer handling: success toasts and refetches; version conflicts close and alert; others stay in the form. */
function useSettle(onClose: () => void, onConflict: Conflict) {
  const router = useRouter();
  return (res: { ok: true } | { ok: false; problem: Problem }, success: string, onError: (p: Problem) => void) => {
    if (res.ok) {
      toast.add({ title: success, type: "success" });
      onClose();
      router.refresh();
      return true;
    }
    if (res.problem.status === 412 || res.problem.code === "version_mismatch" || res.problem.code === "fiscal_year_closed") {
      onClose();
      onConflict(problemText(res.problem));
      router.refresh();
      return false;
    }
    onError(res.problem);
    return false;
  };
}

// ---------------------------------------------------------------------------------------------------------------

const addSchema = z.object({
  committeeId: z.string().min(1, "Choose a committee."),
  name: z.string().trim().min(2, "Name the budget line, for example 'Events'.").max(80, "Name the budget line, for example 'Events'."),
  amount: amountMinor("Enter 0 or more.").refine((v) => v === null || v >= 0, "Enter 0 or more."),
  notes: z.string().trim().max(500, "Keep notes under 500 characters."),
});
type AddValues = z.input<typeof addSchema>;

export function AddAllocationDialog({
  ctx,
  committees,
  onClose,
  onConflict,
}: {
  ctx: AllocCtx;
  committees: { id: string; name: string }[];
  onClose: () => void;
  onConflict: Conflict;
}) {
  const formId = useId();
  const { key, renew } = useIdemKey();
  const [alert, setAlert] = useState<string | null>(null);
  const settle = useSettle(onClose, onConflict);
  const form = useForm<AddValues>({ resolver: zodResolver(addSchema), defaultValues: { committeeId: "", name: "", amount: null, notes: "" } });
  const submit = form.handleSubmit(async (v) => {
    setAlert(null);
    const res = await createAllocationAction(
      ctx.campId,
      {
        fiscalYearId: ctx.fiscalYearId,
        committeeId: v.committeeId,
        name: v.name.trim(),
        amount: { amountMinor: v.amount ?? 0, currency: ctx.baseCurrency },
        ...(v.notes.trim() ? { notes: v.notes.trim() } : {}),
      },
      key,
    );
    const done = settle(res, "Allocation added", (p) => {
      if (p.code === "duplicate") {
        const committee = committees.find((c) => c.id === v.committeeId)?.name ?? "This committee";
        form.setError("name", { message: `${committee} already has a '${v.name.trim()}' budget line this year. Adjust that one instead.` });
        return;
      }
      const unmapped = applyServerErrors(form, p);
      setAlert(unmapped.length ? unmapped.join(" ") : null);
    });
    if (done) renew();
  });
  return (
    <Shell title="Add allocation" description={`Amounts are in ${ctx.baseCurrency}, the year's base currency.`} onClose={onClose} formId={formId} pending={form.formState.isSubmitting} submitLabel="Add allocation">
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <ComboboxField
          name="committeeId"
          control={form.control}
          label="Committee"
          placeholder="Search committees"
          options={committees.map((c) => ({ value: c.id, label: c.name }))}
        />
        <TextField name="name" control={form.control} label="Budget line name" placeholder="Events" />
        <MoneyField name="amount" control={form.control} label="Amount" currency={ctx.baseCurrency} />
        <TextareaField name="notes" control={form.control} label="Notes (optional)" rows={3} />
        <UnmappedAlert text={alert} />
      </form>
    </Shell>
  );
}

// ---------------------------------------------------------------------------------------------------------------

export function AdjustAllocationDialog({ ctx, allocation, onClose, onConflict }: { ctx: AllocCtx; allocation: Allocation; onClose: () => void; onConflict: Conflict }) {
  const formId = useId();
  const { key, renew } = useIdemKey();
  const [alert, setAlert] = useState<string | null>(null);
  const settle = useSettle(onClose, onConflict);
  const maxDecrease = Math.max(allocation.balances.available.amountMinor, 0);
  const maxText = formatMoney({ amountMinor: maxDecrease, currency: ctx.baseCurrency });
  const schema = z
    .object({
      direction: z.string().refine((v) => v === "increase" || v === "decrease", "Choose increase or decrease."),
      amount: amountMinor("Enter an amount greater than 0.").refine((v) => v === null || v > 0, "Enter an amount greater than 0."),
      reason,
    })
    .superRefine((v, c) => {
      if (v.direction === "decrease" && v.amount !== null && v.amount > maxDecrease)
        c.addIssue({ code: "custom", path: ["amount"], message: `You can lower this by at most ${maxText}.` });
    });
  type V = z.input<typeof schema>;
  const form = useForm<V>({ resolver: zodResolver(schema), defaultValues: { direction: "increase", amount: null, reason: "" } });
  const submit = form.handleSubmit(async (v) => {
    setAlert(null);
    const res = await adjustAllocationAction(
      ctx.campId,
      allocation.id,
      { direction: v.direction as "increase" | "decrease", amount: { amountMinor: v.amount ?? 0, currency: ctx.baseCurrency }, reason: v.reason.trim() },
      allocation.version,
      key,
    );
    const done = settle(res, "Allocation adjusted", (p) => {
      if (p.code === "below_spent") {
        form.setError("amount", { message: `You can lower this by at most ${maxText}; the rest is already committed or spent.` });
        return;
      }
      const unmapped = applyServerErrors(form, p);
      setAlert(unmapped.length ? unmapped.join(" ") : problemText(p));
    });
    if (done) renew();
  });
  return (
    <Shell title={`Adjust ${allocation.name}`} description={allocation.committee.name} onClose={onClose} formId={formId} pending={form.formState.isSubmitting} submitLabel="Adjust allocation">
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <MetaList
          items={[
            { label: "Allocated", value: <MoneyText value={allocation.balances.allocated} /> },
            { label: "Committed and spent", value: <MoneyText value={{ amountMinor: allocation.balances.committed.amountMinor + allocation.balances.actual.amountMinor, currency: ctx.baseCurrency }} /> },
            { label: "Available", value: <MoneyText value={allocation.balances.available} emphasis /> },
          ]}
        />
        <ToggleGroupField
          name="direction"
          control={form.control}
          label="Adjustment"
          options={[
            { value: "increase", label: "Increase" },
            { value: "decrease", label: "Decrease" },
          ]}
        />
        <MoneyField name="amount" control={form.control} label="Amount" currency={ctx.baseCurrency} />
        <TextareaField name="reason" control={form.control} label="Reason" rows={3} description="Kept in the audit history." />
        <UnmappedAlert text={alert} />
      </form>
    </Shell>
  );
}

// ---------------------------------------------------------------------------------------------------------------

export function TransferDialog({
  ctx,
  allocations,
  fromId,
  onClose,
  onConflict,
}: {
  ctx: AllocCtx;
  allocations: Allocation[];
  fromId?: string;
  onClose: () => void;
  onConflict: Conflict;
}) {
  const formId = useId();
  const { key, renew } = useIdemKey();
  const [alert, setAlert] = useState<string | null>(null);
  const settle = useSettle(onClose, onConflict);
  const byId = new Map(allocations.map((a) => [a.id, a]));
  const schema = z
    .object({
      fromAllocationId: z.string().min(1, "Choose two different budget lines."),
      toAllocationId: z.string().min(1, "Choose two different budget lines."),
      amount: amountMinor("Enter an amount greater than 0.").refine((v) => v === null || v > 0, "Enter an amount greater than 0."),
      reason,
    })
    .superRefine((v, c) => {
      if (v.fromAllocationId && v.fromAllocationId === v.toAllocationId)
        c.addIssue({ code: "custom", path: ["toAllocationId"], message: "Choose two different budget lines." });
      const from = byId.get(v.fromAllocationId);
      if (from && v.amount !== null && v.amount > Math.max(from.balances.available.amountMinor, 0))
        c.addIssue({
          code: "custom",
          path: ["amount"],
          message: `You can move at most ${formatMoney({ amountMinor: Math.max(from.balances.available.amountMinor, 0), currency: ctx.baseCurrency })} from this line.`,
        });
    });
  type V = z.input<typeof schema>;
  const form = useForm<V>({ resolver: zodResolver(schema), defaultValues: { fromAllocationId: fromId ?? "", toAllocationId: "", amount: null, reason: "" } });
  const from = byId.get(useWatch({ control: form.control, name: "fromAllocationId" }));
  const options = allocations.map((a) => ({ value: a.id, label: `${a.committee.name}: ${a.name}` }));
  const submit = form.handleSubmit(async (v) => {
    setAlert(null);
    const res = await transferFundsAction(
      ctx.campId,
      { fromAllocationId: v.fromAllocationId, toAllocationId: v.toAllocationId, amount: { amountMinor: v.amount ?? 0, currency: ctx.baseCurrency }, reason: v.reason.trim() },
      key,
    );
    const done = settle(res, "Funds transferred", (p) => {
      const unmapped = applyServerErrors(form, p);
      setAlert(unmapped.length ? unmapped.join(" ") : problemText(p));
    });
    if (done) renew();
  });
  return (
    <Shell title="Transfer funds" description={`Both lines are in ${ctx.baseCurrency}; cross-currency transfers aren't possible.`} onClose={onClose} formId={formId} pending={form.formState.isSubmitting} submitLabel="Transfer funds">
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <SelectField name="fromAllocationId" control={form.control} label="From" options={options} placeholder="Choose a budget line" />
        {from ? (
          <p className="-mt-2 text-sm text-muted-foreground">
            Available on this line: <MoneyText value={from.balances.available} />
          </p>
        ) : null}
        <SelectField name="toAllocationId" control={form.control} label="To" options={options} placeholder="Choose a budget line" />
        <MoneyField name="amount" control={form.control} label="Amount" currency={ctx.baseCurrency} />
        <TextareaField name="reason" control={form.control} label="Reason" rows={3} description="Kept in the audit history." />
        <UnmappedAlert text={alert} />
      </form>
    </Shell>
  );
}
