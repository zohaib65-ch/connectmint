"use client";

// FIN-07 Add expense: a direct commitment (for example a vendor contract) on an open-year budget line.
// 409 insufficient_funds shows the shortfall; never optimistic.

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { SelectField, TextField } from "@/components/forms/fields";
import { DateField, MoneyField } from "@/components/forms/fields-advanced";
import { ComboboxField, type ComboOption } from "@/components/forms/fields-choice";
import { toast } from "@/components/ui/toast";
import type { Allocation, Money } from "@/lib/api/domains/finance/types";
import { createExpenseAction, loadReceiptsAction } from "../../actions";
import { formatMoney } from "../../labels";
import { newKey, OfflineNotice, problemText, useOffline } from "../CShared";
import { DialogShell, FormAlert } from "../receipts/ReceiptDialogs";

const schema = z
  .object({
    committeeId: z.string().min(1, "Choose a committee."),
    allocationId: z.string().min(1, "Choose the budget line to charge."),
    description: z.string().trim().min(3, "Describe the expense.").max(160, "Describe the expense."),
    vendor: z.string().trim().min(2, "Enter the vendor.").max(120, "Enter the vendor."),
    currency: z.string().length(3, "Choose a currency."),
    amount: z.number().int().nullable(),
    dueDate: z.string(),
    receiptIds: z.array(z.string()).max(10, "Upload up to 10 receipts at a time."),
  })
  .superRefine((v, ctx) => {
    if (v.amount === null || v.amount <= 0) ctx.addIssue({ code: "custom", path: ["amount"], message: "Enter an amount greater than 0." });
  });
type Values = z.infer<typeof schema>;

export function AddExpenseDialog({
  campId,
  allocations,
  currencies,
  baseCurrency,
  onClose,
}: {
  campId: string;
  allocations: Allocation[];
  currencies: string[];
  baseCurrency: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const offline = useOffline();
  const formId = useId();
  const [key] = useState(newKey);
  const [alert, setAlert] = useState<string | null>(null);
  const [receipts, setReceipts] = useState<ComboOption[]>([]);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { committeeId: "", allocationId: "", description: "", vendor: "", currency: baseCurrency, amount: null, dueDate: "", receiptIds: [] },
  });
  const committeeId = useWatch({ control: form.control, name: "committeeId" });
  const currency = useWatch({ control: form.control, name: "currency" });
  const lastCurrency = useRef(currency);
  const lastCommittee = useRef(committeeId);

  useEffect(() => {
    if (lastCurrency.current !== currency) {
      lastCurrency.current = currency;
      form.setValue("amount", null);
    }
    if (lastCommittee.current !== committeeId) {
      lastCommittee.current = committeeId;
      form.setValue("allocationId", "");
    }
  }, [currency, committeeId, form]);

  useEffect(() => {
    let live = true;
    void loadReceiptsAction(campId, { linked: false, limit: 100 }).then((res) => {
      if (live && res.ok) setReceipts(res.data.items.map((r) => ({ value: r.id, label: `${r.vendor} (${formatMoney(r.amount)})` })));
    });
    return () => {
      live = false;
    };
  }, [campId]);

  const committees = [...new Map(allocations.map((a) => [a.committee.id, a.committee.name])).entries()].map(([value, label]) => ({ value, label }));
  const lines = allocations.filter((a) => a.committee.id === committeeId);

  const submit = form.handleSubmit(async (v) => {
    setAlert(null);
    const res = await createExpenseAction(
      campId,
      {
        allocationId: v.allocationId,
        description: v.description.trim(),
        vendor: v.vendor.trim(),
        amount: { amountMinor: v.amount ?? 0, currency: v.currency },
        ...(v.dueDate ? { dueDate: v.dueDate } : {}),
        ...(v.receiptIds.length ? { receiptIds: v.receiptIds } : {}),
      },
      key,
    );
    if (res.ok) {
      toast.add({ title: "Expense added", type: "success" });
      onClose();
      router.refresh();
      return;
    }
    if (res.problem.code === "insufficient_funds") {
      const line = allocations.find((a) => a.id === v.allocationId)?.name ?? "the budget line";
      const shortfall = (res.problem.current as { shortfall?: Money } | undefined)?.shortfall;
      return setAlert(
        shortfall ? `This would take ${line} over budget by ${formatMoney(shortfall)}. Adjust the allocation first.` : problemText(res.problem),
      );
    }
    const unmapped = applyServerErrors(form, res.problem);
    setAlert(unmapped.length ? unmapped.join(" ") : problemText(res.problem));
  });

  return (
    <DialogShell
      title="Add expense"
      description="Record a direct commitment, for example a vendor contract."
      formId={formId}
      pending={form.formState.isSubmitting}
      submitLabel="Add expense"
      disabled={offline}
      onClose={onClose}
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <OfflineNotice message="You're offline. Connect to see expenses." />
        <ComboboxField name="committeeId" control={form.control} label="Committee" options={committees} placeholder="Search committees" />
        <SelectField
          name="allocationId"
          control={form.control}
          label="Budget line"
          options={lines.map((a) => ({ value: a.id, label: `${a.name} (${formatMoney(a.balances.available)} available)` }))}
          placeholder={committeeId ? "Choose a budget line" : "Choose a committee first"}
        />
        <TextField name="description" control={form.control} label="Description" />
        <TextField name="vendor" control={form.control} label="Vendor" autoComplete="organization" />
        <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
          <MoneyField key={currency} name="amount" control={form.control} label="Amount" currency={currency} />
          <SelectField name="currency" control={form.control} label="Currency" options={currencies.map((c) => ({ value: c, label: c }))} />
        </div>
        <DateField name="dueDate" control={form.control} label="Due date (optional)" />
        <ComboboxField
          name="receiptIds"
          control={form.control}
          label="Receipts (optional)"
          description="Unlinked receipts from the receipt center."
          options={receipts}
          multiple
          emptyText="No unlinked receipts."
        />
        <FormAlert text={alert} />
      </form>
    </DialogShell>
  );
}
