"use client";

// FIN-05 Edit details, Reject receipt and Link to expense or request. Each sends an Idempotency-Key, versioned
// writes send the loaded version (If-Match). A 409/412 closes the dialog, explains and refreshes.

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, type ReactNode } from "react";
import { useForm, type Control } from "react-hook-form";
import { z } from "zod";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { TextareaField } from "@/components/forms/fields";
import { ComboboxField, type ComboOption } from "@/components/forms/fields-choice";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import type { Problem } from "@/lib/api/problem";
import type { Receipt } from "@/lib/api/domains/finance/types";
import { linkReceiptAction, loadExpensesAction, loadRequestsAction, reviewReceiptAction, updateReceiptAction } from "../../actions";
import { formatMoney } from "../../labels";
import { newKey, problemText } from "../CShared";
import { ReceiptFields, receiptFormSchema, receiptInput, type ReceiptFormValues } from "./ReceiptFields";

export function DialogShell({
  title,
  description,
  formId,
  pending,
  submitLabel,
  destructive,
  disabled,
  onClose,
  children,
}: {
  title: string;
  description?: string;
  formId: string;
  pending: boolean;
  submitLabel: string;
  destructive?: boolean;
  disabled?: boolean;
  onClose: () => void;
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
          <SubmitButton form={formId} className="h-11" pending={pending} disabled={disabled} variant={destructive ? "destructive" : "default"}>
            {submitLabel}
          </SubmitButton>
        </>
      }
    >
      {children}
    </ResponsiveDialog>
  );
}

export function FormAlert({ text }: { text: string | null }) {
  return text ? (
    <Alert variant="destructive" className="bg-destructive-soft">
      <AlertDescription className="text-foreground">{text}</AlertDescription>
    </Alert>
  ) : null;
}

/** Conflict copy for 409/412 (refetch and explain), else null. */
function conflict(p: Problem): string | null {
  if (p.status === 412) return "This receipt changed while you were working. The latest details are shown.";
  if (p.status === 409 && p.code !== "duplicate") return problemText(p);
  return null;
}

type Common = { campId: string; receipt: Receipt; onClose: () => void };

export function EditReceiptDialog({ campId, receipt, currencies, today, onClose }: Common & { currencies: string[]; today: string }) {
  const router = useRouter();
  const formId = useId();
  const [key] = useState(newKey);
  const [alert, setAlert] = useState<string | null>(null);
  const form = useForm<ReceiptFormValues>({
    resolver: zodResolver(receiptFormSchema(today, false)),
    defaultValues: {
      vendor: receipt.vendor,
      receiptDate: receipt.receiptDate,
      currency: receipt.currency,
      amount: receipt.amount.amountMinor,
      taxAmount: receipt.taxAmount?.amountMinor ?? null,
      receiptNumber: receipt.receiptNumber ?? "",
      notes: receipt.notes ?? "",
      duplicateReason: receipt.duplicateReason ?? "",
    },
  });
  const options = currencies.includes(receipt.currency) ? currencies : [receipt.currency, ...currencies];
  const submit = form.handleSubmit(async (v) => {
    const { duplicateReason, ...input } = receiptInput(v);
    const res = await updateReceiptAction(campId, receipt.id, { ...input, ...(receipt.duplicate ? { duplicateReason } : {}) }, receipt.version, key);
    if (res.ok) {
      toast.add({ title: "Receipt updated", type: "success" });
      onClose();
      router.refresh();
      return;
    }
    const msg = conflict(res.problem);
    if (msg) {
      toast.add({ title: "Receipt not updated", description: msg, type: "error" });
      onClose();
      router.refresh();
      return;
    }
    const unmapped = applyServerErrors(form, res.problem);
    setAlert(unmapped.length ? unmapped.join(" ") : problemText(res.problem));
  });
  return (
    <DialogShell title="Edit receipt details" formId={formId} pending={form.formState.isSubmitting} submitLabel="Save changes" onClose={onClose}>
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <ReceiptFields form={form} currencies={options} today={today} />
        {receipt.duplicate ? (
          <TextareaField name="duplicateReason" control={form.control as Control<ReceiptFormValues>} label="Why isn't this a duplicate?" rows={2} />
        ) : null}
        <FormAlert text={alert} />
      </form>
    </DialogShell>
  );
}

const rejectSchema = z.object({
  reason: z.string().trim().min(5, "Say why you're rejecting this receipt.").max(500, "Say why you're rejecting this receipt."),
});

export function RejectReceiptDialog({ campId, receipt, onClose }: Common) {
  const router = useRouter();
  const formId = useId();
  const [key] = useState(newKey);
  const [alert, setAlert] = useState<string | null>(null);
  const form = useForm<z.infer<typeof rejectSchema>>({ resolver: zodResolver(rejectSchema), defaultValues: { reason: "" } });
  const submit = form.handleSubmit(async (v) => {
    const res = await reviewReceiptAction(campId, receipt.id, { outcome: "rejected", reason: v.reason.trim() }, receipt.version, key);
    if (res.ok) {
      toast.add({ title: "Receipt rejected", type: "success" });
      onClose();
      router.refresh();
      return;
    }
    const msg = conflict(res.problem);
    if (msg) {
      toast.add({ title: "Receipt not rejected", description: msg, type: "error" });
      onClose();
      router.refresh();
      return;
    }
    const unmapped = applyServerErrors(form, res.problem);
    setAlert(unmapped.length ? unmapped.join(" ") : problemText(res.problem));
  });
  return (
    <DialogShell
      title="Reject receipt"
      description={`${receipt.uploadedBy.name} is notified with your reason.`}
      formId={formId}
      pending={form.formState.isSubmitting}
      submitLabel="Reject receipt"
      destructive
      onClose={onClose}
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextareaField name="reason" control={form.control} label="Rejection reason" rows={3} />
        <FormAlert text={alert} />
      </form>
    </DialogShell>
  );
}

const linkSchema = z.object({ target: z.string().min(1, "Choose an expense or request.") });

/** Link picker: expenses (FIN/ADM) and requests (own only for submitters). Option value is "expense:id" / "request:id". */
export function LinkReceiptDialog({ campId, receipt, full, onClose }: Common & { full: boolean }) {
  const router = useRouter();
  const formId = useId();
  const [key] = useState(newKey);
  const [alert, setAlert] = useState<string | null>(null);
  const [options, setOptions] = useState<ComboOption[] | null>(null);
  const form = useForm<z.infer<typeof linkSchema>>({ resolver: zodResolver(linkSchema), defaultValues: { target: "" } });

  useEffect(() => {
    let live = true;
    void (async () => {
      const [expenses, requests] = await Promise.all([
        full ? loadExpensesAction(campId, { limit: 100 }) : Promise.resolve(null),
        loadRequestsAction(campId, { limit: 100, ...(full ? {} : { mine: true }) }),
      ]);
      if (!live) return;
      const linked = new Set(receipt.links.map((l) => `${l.targetType}:${l.targetId}`));
      const list: ComboOption[] = [
        ...(expenses?.ok
          ? expenses.data.items.map((e) => ({ value: `expense:${e.id}`, label: `${e.reference} ${e.description} (${formatMoney(e.committed)})` }))
          : []),
        ...(requests.ok ? requests.data.items.map((r) => ({ value: `request:${r.id}`, label: `${r.reference} ${r.title} (${formatMoney(r.amount)})` })) : []),
      ].map((o) => (linked.has(o.value) ? { ...o, label: `${o.label}, already linked` } : o));
      setOptions(list);
      if (!requests.ok) setAlert(problemText(requests.problem));
    })();
    return () => {
      live = false;
    };
  }, [campId, full, receipt.links]);

  const submit = form.handleSubmit(async (v) => {
    const [targetType, targetId] = v.target.split(":") as ["expense" | "request", string];
    const res = await linkReceiptAction(campId, receipt.id, { targetType, targetId }, key);
    if (res.ok) {
      toast.add({ title: "Receipt linked", type: "success" });
      onClose();
      router.refresh();
      return;
    }
    if (res.problem.code === "duplicate") {
      const label = options?.find((o) => o.value === v.target)?.label.split(" ")[0] ?? "that record";
      return setAlert(`This receipt is already linked to ${label}.`);
    }
    const unmapped = applyServerErrors(form, res.problem);
    setAlert(unmapped.length ? unmapped.join(" ") : problemText(res.problem));
  });

  return (
    <DialogShell
      title="Link receipt"
      description={full ? "Search expenses and requests by reference or description." : "Link this receipt to one of your requests."}
      formId={formId}
      pending={form.formState.isSubmitting}
      submitLabel="Link receipt"
      disabled={options === null}
      onClose={onClose}
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        {options === null ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner /> Loading expenses and requests
          </p>
        ) : (
          <ComboboxField
            name="target"
            control={form.control}
            label={full ? "Expense or request" : "Request"}
            options={options}
            placeholder="Search by reference"
            emptyText="No expenses or requests match."
          />
        )}
        <FormAlert text={alert} />
      </form>
    </DialogShell>
  );
}
