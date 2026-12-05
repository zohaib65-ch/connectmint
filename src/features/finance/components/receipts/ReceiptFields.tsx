"use client";

// ReceiptForm fields (FIN-05): vendor, date, amount and currency, tax, number, notes. Amounts are integer minor
// units from MoneyField; switching currency clears the amounts because their minor-unit digits may differ.

import { useEffect, useRef } from "react";
import { useWatch, type Control, type UseFormReturn } from "react-hook-form";
import { z } from "zod";
import { SelectField, TextareaField, TextField } from "@/components/forms/fields";
import { DateField, MoneyField } from "@/components/forms/fields-advanced";

export const receiptFormSchema = (today: string, duplicate: boolean) =>
  z
    .object({
      vendor: z.string().trim().min(2, "Enter the vendor.").max(120, "Enter the vendor."),
      receiptDate: z.string().min(1, "Enter the receipt date."),
      currency: z.string().length(3, "Choose a currency."),
      amount: z.number().int().nullable(),
      taxAmount: z.number().int().nullable(),
      receiptNumber: z.string().trim().max(60, "Keep the receipt number under 60 characters."),
      notes: z.string().trim().max(500, "Keep notes under 500 characters."),
      duplicateReason: z.string().trim().max(500, "Say why this isn't a duplicate, or remove the receipt."),
    })
    .superRefine((v, ctx) => {
      if (v.receiptDate && v.receiptDate > today)
        ctx.addIssue({ code: "custom", path: ["receiptDate"], message: "The receipt date can't be in the future." });
      if (v.amount === null || v.amount <= 0) ctx.addIssue({ code: "custom", path: ["amount"], message: "Enter the receipt amount." });
      if (v.taxAmount !== null && (v.taxAmount < 0 || (v.amount !== null && v.taxAmount > v.amount)))
        ctx.addIssue({ code: "custom", path: ["taxAmount"], message: "Tax can't be more than the receipt amount." });
      if (duplicate && v.duplicateReason.length < 5)
        ctx.addIssue({ code: "custom", path: ["duplicateReason"], message: "Say why this isn't a duplicate, or remove the receipt." });
    });

export type ReceiptFormValues = z.infer<ReturnType<typeof receiptFormSchema>>;

export const emptyReceipt = (currency: string): ReceiptFormValues => ({
  vendor: "",
  receiptDate: "",
  currency,
  amount: null,
  taxAmount: null,
  receiptNumber: "",
  notes: "",
  duplicateReason: "",
});

/** The API body from validated values. */
export function receiptInput(v: ReceiptFormValues) {
  return {
    vendor: v.vendor.trim(),
    receiptDate: v.receiptDate,
    amount: { amountMinor: v.amount ?? 0, currency: v.currency },
    ...(v.taxAmount !== null ? { taxAmount: { amountMinor: v.taxAmount, currency: v.currency } } : {}),
    receiptNumber: v.receiptNumber.trim() || undefined,
    notes: v.notes.trim() || undefined,
    duplicateReason: v.duplicateReason.trim() || undefined,
  };
}

export function ReceiptFields({
  form,
  currencies,
  today,
  prefix,
}: {
  form: UseFormReturn<ReceiptFormValues>;
  currencies: string[];
  today: string;
  /** Distinguishes field ids when several forms share a dialog. */
  prefix?: string;
}) {
  const c = form.control as Control<ReceiptFormValues>;
  const currency = useWatch({ control: c, name: "currency" });
  const last = useRef(currency);
  useEffect(() => {
    if (last.current === currency) return;
    last.current = currency;
    form.setValue("amount", null);
    form.setValue("taxAmount", null);
  }, [currency, form]);
  const options = currencies.map((code) => ({ value: code, label: code }));
  return (
    <div className="flex flex-col gap-4" data-receipt-form={prefix}>
      <TextField name="vendor" control={c} label="Vendor" autoComplete="organization" />
      <DateField name="receiptDate" control={c} label="Receipt date" disabled={(d) => d > new Date(`${today}T23:59:59`)} />
      <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
        <MoneyField key={`amount-${currency}`} name="amount" control={c} label="Amount" currency={currency} />
        <SelectField name="currency" control={c} label="Currency" options={options} />
      </div>
      <MoneyField key={`tax-${currency}`} name="taxAmount" control={c} label="Tax amount (optional)" currency={currency} />
      <TextField name="receiptNumber" control={c} label="Receipt number (optional)" />
      <TextareaField name="notes" control={c} label="Notes (optional)" rows={3} />
    </div>
  );
}
