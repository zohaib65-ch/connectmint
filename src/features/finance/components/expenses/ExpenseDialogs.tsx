"use client";

// FIN-08 PaymentDialog, RefundDialog, CancelCommitmentDialog and the receipt link picker scoped to one expense.
// Every call sends an Idempotency-Key; versioned calls send the loaded version. Never optimistic.

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useId, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { SelectField, TextareaField, TextField } from "@/components/forms/fields";
import { DateField, MoneyField } from "@/components/forms/fields-advanced";
import { ComboboxField, type ComboOption } from "@/components/forms/fields-choice";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Spinner } from "@/components/ui/spinner";
import type { ExchangeQuote, Expense, FiscalYear, Money } from "@/lib/api/domains/finance/types";
import type { Problem } from "@/lib/api/problem";
import { cancelCommitmentAction, linkReceiptAction, loadReceiptsAction, quoteAction, recordPaymentAction, recordRefundAction } from "../../actions";
import { formatMoney, formatRate, paymentMethodLabels, problemMessages } from "../../labels";
import { newKey, problemText } from "../CShared";
import { DialogShell, FormAlert } from "../receipts/ReceiptDialogs";

/** Outcome handed back to the page: success toast, or a conflict to explain after a refetch. */
export type Settle = (outcome: { ok: true; toast: string } | { ok: false; notice: string }) => void;

type Common = { campId: string; expense: Expense; onClose: () => void; settle: Settle };

const CHANGED = "This expense changed while you were working. Check the balances and try again.";

/** 412 and conflicting 409s close the dialog and refetch; everything else stays in the dialog. Returns true if handled. */
function conflict(p: Problem, settle: Settle): boolean {
  if (p.status === 412) {
    settle({ ok: false, notice: CHANGED });
    return true;
  }
  if (p.code === "already_cancelled" || p.code === "fiscal_year_closed") {
    settle({ ok: false, notice: problemText(p) });
    return true;
  }
  return false;
}

const reasonSchema = (message: string) => z.string().trim().min(5, message).max(500, message);

// ---- Payment ----

const methods = Object.entries(paymentMethodLabels).map(([value, label]) => ({ value, label }));

function inClosedYear(date: string, years: FiscalYear[]) {
  return years.some((y) => y.status === "closed" && date >= y.startDate && date <= y.endDate);
}

export function PaymentDialog({ campId, expense, onClose, settle, today, years, baseCurrency }: Common & { today: string; years: FiscalYear[]; baseCurrency: string }) {
  const formId = useId();
  const [key] = useState(newKey);
  const [alert, setAlert] = useState<string | null>(null);
  const [receipts, setReceipts] = useState<ComboOption[]>(expense.receipts.map((r) => ({ value: r.id, label: `${r.vendor} (${formatMoney(r.amount)})` })));
  const [quote, setQuote] = useState<{ q: ExchangeQuote } | { error: string } | null>(null);
  const outstanding = expense.outstanding;
  const schema = z
    .object({
      amount: z.number().int().nullable(),
      currency: z.string().length(3, "Choose a currency."),
      paidOn: z.string().min(1, "Choose a date up to today."),
      method: z.string().min(1, "Choose how it was paid."),
      reference: z.string().trim().max(80, "Keep the reference under 80 characters."),
      receiptId: z.string(),
    })
    .superRefine((v, ctx) => {
      if (v.amount === null || v.amount <= 0) ctx.addIssue({ code: "custom", path: ["amount"], message: "Enter an amount greater than 0." });
      else if (v.amount > outstanding.amountMinor) ctx.addIssue({ code: "custom", path: ["amount"], message: `Enter ${formatMoney(outstanding)} or less.` });
      if (v.paidOn && v.paidOn > today) ctx.addIssue({ code: "custom", path: ["paidOn"], message: "Choose a date up to today." });
      else if (v.paidOn && inClosedYear(v.paidOn, years)) ctx.addIssue({ code: "custom", path: ["paidOn"], message: "That date is in a closed fiscal year." });
    });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { amount: null, currency: expense.committed.currency, paidOn: today, method: "", reference: "", receiptId: "" },
  });
  const amount = useWatch({ control: form.control, name: "amount" });
  const paidOn = useWatch({ control: form.control, name: "paidOn" });
  const foreign = expense.committed.currency !== baseCurrency;

  useEffect(() => {
    let live = true;
    void loadReceiptsAction(campId, { linked: false, limit: 100 }).then((res) => {
      if (!live || !res.ok) return;
      setReceipts((linked) => [
        ...linked,
        ...res.data.items.filter((r) => !linked.some((l) => l.value === r.id)).map((r) => ({ value: r.id, label: `${r.vendor} (${formatMoney(r.amount)}), not linked` })),
      ]);
    });
    return () => {
      live = false;
    };
  }, [campId]);

  // Base-currency quote for foreign payments: the UI asks the API and never multiplies amounts itself.
  useEffect(() => {
    if (!foreign || !amount || amount <= 0 || !paidOn) return;
    let live = true;
    const t = setTimeout(() => {
      void quoteAction(campId, { from: expense.committed.currency, to: baseCurrency, amountMinor: amount, date: paidOn }).then((res) => {
        if (!live) return;
        setQuote(res.ok ? { q: res.data } : { error: problemMessages[res.problem.code] ?? problemText(res.problem) });
      });
    }, 400);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [amount, paidOn, foreign, campId, expense.committed.currency, baseCurrency]);

  const submit = form.handleSubmit(async (v) => {
    setAlert(null);
    const res = await recordPaymentAction(
      campId,
      expense.id,
      {
        amount: { amountMinor: v.amount ?? 0, currency: expense.committed.currency },
        paidOn: v.paidOn,
        method: v.method as never,
        ...(v.reference.trim() ? { reference: v.reference.trim() } : {}),
        ...(v.receiptId ? { receiptId: v.receiptId } : {}),
      },
      expense.version,
      key,
    );
    if (res.ok) return settle({ ok: true, toast: "Payment recorded" });
    if (conflict(res.problem, settle)) return;
    if (res.problem.code === "exceeds_outstanding") {
      const owed = (res.problem.current as { outstanding?: Money } | undefined)?.outstanding ?? outstanding;
      form.setError("amount", { type: "server", message: `The payment is more than the ${formatMoney(owed)} still owed. Enter ${formatMoney(owed)} or less.` });
      return;
    }
    const unmapped = applyServerErrors(form, res.problem);
    setAlert(unmapped.length ? unmapped.join(" ") : problemText(res.problem));
  });

  return (
    <DialogShell
      title="Record payment"
      description={`${formatMoney(outstanding)} is still owed on ${expense.reference}.`}
      formId={formId}
      pending={form.formState.isSubmitting}
      submitLabel="Record payment"
      onClose={onClose}
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
          <MoneyField name="amount" control={form.control} label="Payment amount" currency={expense.committed.currency} />
          <SelectField
            name="currency"
            control={form.control}
            label="Payment currency"
            options={[{ value: expense.committed.currency, label: expense.committed.currency }]}
            description="Payments are recorded in the expense currency."
          />
        </div>
        {foreign && quote ? (
          "q" in quote ? (
            <p className="text-sm text-muted-foreground">
              About <MoneyText value={quote.q.converted} /> at {formatRate(quote.q.rate, expense.committed.currency, baseCurrency)}, effective {quote.q.effectiveOn}.
            </p>
          ) : (
            <Alert className="bg-attention-soft">
              <AlertDescription className="text-foreground">{quote.error}</AlertDescription>
            </Alert>
          )
        ) : null}
        <DateField name="paidOn" control={form.control} label="Payment date" disabled={(d) => d > new Date(`${today}T23:59:59`)} />
        <SelectField name="method" control={form.control} label="Method" options={methods} />
        <TextField name="reference" control={form.control} label="Payment reference (optional)" />
        <ComboboxField name="receiptId" control={form.control} label="Receipt (optional)" options={receipts} emptyText="No receipts to choose." />
        <FormAlert text={alert} />
      </form>
    </DialogShell>
  );
}

// ---- Refund ----

export function RefundDialog({ campId, expense, onClose, settle, today }: Common & { today: string }) {
  const formId = useId();
  const [key] = useState(newKey);
  const [alert, setAlert] = useState<string | null>(null);
  // A validation bound only; balances shown on the page are the server's.
  const refundable: Money = { amountMinor: expense.paid.amountMinor - expense.refunded.amountMinor, currency: expense.committed.currency };
  const schema = z
    .object({ amount: z.number().int().nullable(), refundedOn: z.string().min(1, "Choose a date up to today."), reason: reasonSchema("Say why the money came back.") })
    .superRefine((v, ctx) => {
      if (v.amount === null || v.amount <= 0 || v.amount > refundable.amountMinor)
        ctx.addIssue({ code: "custom", path: ["amount"], message: `You can refund at most ${formatMoney(refundable)}.` });
      if (v.refundedOn > today) ctx.addIssue({ code: "custom", path: ["refundedOn"], message: "Choose a date up to today." });
    });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { amount: null, refundedOn: today, reason: "" } });
  const submit = form.handleSubmit(async (v) => {
    setAlert(null);
    const res = await recordRefundAction(
      campId,
      expense.id,
      { amount: { amountMinor: v.amount ?? 0, currency: expense.committed.currency }, refundedOn: v.refundedOn, reason: v.reason.trim() },
      expense.version,
      key,
    );
    if (res.ok) return settle({ ok: true, toast: "Refund recorded" });
    if (conflict(res.problem, settle)) return;
    if (res.problem.code === "exceeds_paid") {
      const max = (res.problem.current as { refundable?: Money } | undefined)?.refundable ?? refundable;
      form.setError("amount", { type: "server", message: `You can refund at most ${formatMoney(max)}.` });
      return;
    }
    const unmapped = applyServerErrors(form, res.problem);
    setAlert(unmapped.length ? unmapped.join(" ") : problemText(res.problem));
  });
  return (
    <DialogShell title="Record refund" formId={formId} pending={form.formState.isSubmitting} submitLabel="Record refund" onClose={onClose}>
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <MoneyField name="amount" control={form.control} label="Refund amount" currency={expense.committed.currency} />
        <DateField name="refundedOn" control={form.control} label="Refund date" disabled={(d) => d > new Date(`${today}T23:59:59`)} />
        <TextareaField name="reason" control={form.control} label="Refund reason" rows={3} />
        <FormAlert text={alert} />
      </form>
    </DialogShell>
  );
}

// ---- Cancel commitment ----

const cancelSchema = z.object({ reason: reasonSchema("Say why the rest of this commitment is cancelled.") });

export function CancelCommitmentDialog({ campId, expense, onClose, settle }: Common) {
  const formId = useId();
  const [key] = useState(newKey);
  const [alert, setAlert] = useState<string | null>(null);
  const form = useForm<z.infer<typeof cancelSchema>>({ resolver: zodResolver(cancelSchema), defaultValues: { reason: "" } });
  const submit = form.handleSubmit(async (v) => {
    setAlert(null);
    const res = await cancelCommitmentAction(campId, expense.id, v.reason.trim(), expense.version, key);
    if (res.ok) return settle({ ok: true, toast: "Commitment cancelled" });
    if (conflict(res.problem, settle)) return;
    const unmapped = applyServerErrors(form, res.problem);
    setAlert(unmapped.length ? unmapped.join(" ") : problemText(res.problem));
  });
  const owed = formatMoney(expense.outstanding);
  return (
    <DialogShell
      title="Cancel commitment"
      description={`Cancel the remaining ${owed}? Paid amounts stay recorded and ${owed} returns to ${expense.allocation.name}.`}
      formId={formId}
      pending={form.formState.isSubmitting}
      submitLabel="Cancel commitment"
      destructive
      onClose={onClose}
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextareaField name="reason" control={form.control} label="Cancellation reason" rows={3} />
        <FormAlert text={alert} />
      </form>
    </DialogShell>
  );
}

// ---- Link receipt ----

const linkSchema = z.object({ receiptId: z.string().min(1, "Choose a receipt.") });

export function LinkExpenseReceiptDialog({ campId, expense, onClose, settle }: Common) {
  const formId = useId();
  const [key] = useState(newKey);
  const [alert, setAlert] = useState<string | null>(null);
  const [options, setOptions] = useState<ComboOption[] | null>(null);
  const form = useForm<z.infer<typeof linkSchema>>({ resolver: zodResolver(linkSchema), defaultValues: { receiptId: "" } });
  useEffect(() => {
    let live = true;
    void loadReceiptsAction(campId, { limit: 100 }).then((res) => {
      if (!live) return;
      if (!res.ok) {
        setOptions([]);
        setAlert(problemText(res.problem));
        return;
      }
      const linked = new Set(expense.receipts.map((r) => r.id));
      setOptions(
        res.data.items.map((r) => ({
          value: r.id,
          label: `${r.vendor} (${formatMoney(r.amount)})${linked.has(r.id) ? ", already linked" : r.links.length ? "" : ", not linked"}`,
        })),
      );
    });
    return () => {
      live = false;
    };
  }, [campId, expense.receipts]);
  const submit = form.handleSubmit(async (v) => {
    setAlert(null);
    const res = await linkReceiptAction(campId, v.receiptId, { targetType: "expense", targetId: expense.id }, key);
    if (res.ok) return settle({ ok: true, toast: "Receipt linked" });
    if (res.problem.code === "duplicate") return setAlert(`This receipt is already linked to ${expense.reference}.`);
    if (conflict(res.problem, settle)) return;
    setAlert(problemText(res.problem));
  });
  return (
    <DialogShell
      title="Link receipt"
      description={`Choose a receipt to link to ${expense.reference}.`}
      formId={formId}
      pending={form.formState.isSubmitting}
      submitLabel="Link receipt"
      disabled={options === null}
      onClose={onClose}
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        {options === null ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner /> Loading receipts
          </p>
        ) : (
          <ComboboxField name="receiptId" control={form.control} label="Receipt" options={options} placeholder="Search by vendor" emptyText="No receipts match." />
        )}
        <FormAlert text={alert} />
      </form>
    </DialogShell>
  );
}
