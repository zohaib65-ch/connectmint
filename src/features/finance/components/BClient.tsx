"use client";

// Group B (FIN-02, FIN-03, FIN-04, FIN-09) client helpers: idempotency keys, focus/interval refetch, a money text
// field that keeps the typed string (finance schemas parse it with string arithmetic), and the PaymentDialog.

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { Controller, useForm, type Control, type FieldPath, type FieldValues } from "react-hook-form";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { SelectField, TextField } from "@/components/forms/fields";
import { DateField } from "@/components/forms/fields-advanced";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { Expense, PaymentMethod } from "@/lib/api/domains/finance/types";
import { localDateInZone } from "@/lib/format/date";
import { loadExpenseAction, recordPaymentAction } from "../actions";
import { paymentMethodLabels, problemMessages } from "../labels";
import { paymentSchema, toMoney, type PaymentValues } from "../schemas";

export const newKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/** ErrorState whose "Try again" refetches the server-rendered page. */
export function BRetryError({ title, description, requestId }: { title: string; description?: string; requestId?: string }) {
  const router = useRouter();
  return (
    <ErrorState
      title={title}
      description={description ?? "Try again in a moment."}
      requestId={requestId}
      onRetry={() => router.refresh()}
    />
  );
}

/** OfflineBanner plus the screen's own offline sentence (finance is online only; nothing is queued). */
export function BOffline({ message }: { message: string }) {
  const online = useOnline();
  return (
    <>
      <OfflineBanner />
      {online ? null : (
        <Alert className="mb-4 bg-attention-soft">
          <AlertDescription className="text-foreground">{message}</AlertDescription>
        </Alert>
      )}
    </>
  );
}

/** Refetch on focus and every `seconds` while the tab is visible (FIN-02 real-time rule). */
export function BAutoRefresh({ seconds }: { seconds?: number }) {
  const router = useRouter();
  const online = useOnline();
  useEffect(() => {
    if (!online) return;
    const refresh = () => document.visibilityState === "visible" && router.refresh();
    window.addEventListener("focus", refresh);
    const timer = seconds ? window.setInterval(refresh, seconds * 1000) : undefined;
    return () => {
      window.removeEventListener("focus", refresh);
      if (timer) window.clearInterval(timer);
    };
  }, [router, seconds, online]);
  return null;
}

/** Money typed as text with a currency addon; the schema turns it into minor units. */
export function BMoneyTextField<T extends FieldValues>({
  name,
  control,
  label,
  description,
  currency,
}: {
  name: FieldPath<T>;
  control: Control<T>;
  label: string;
  description?: React.ReactNode;
  currency: string;
}) {
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
          <InputGroup>
            <InputGroupAddon>
              <InputGroupText>{currency || "—"}</InputGroupText>
            </InputGroupAddon>
            <InputGroupInput
              {...field}
              id={field.name}
              value={field.value ?? ""}
              inputMode="decimal"
              placeholder="0.00"
              autoComplete="off"
              className="tabular"
              aria-invalid={fieldState.invalid}
            />
          </InputGroup>
          {description ? <FieldDescription>{description}</FieldDescription> : null}
          {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
        </Field>
      )}
    />
  );
}

const methodOptions = (Object.keys(paymentMethodLabels) as PaymentMethod[]).map((m) => ({ value: m, label: paymentMethodLabels[m] }));

/** PaymentDialog (fields as FIN-08) against the linked expense; loads the expense for its version and outstanding. */
export function BPaymentDialog({
  campId,
  expenseId,
  timeZone,
  reference,
  onClose,
}: {
  campId: string;
  expenseId: string;
  timeZone: string;
  reference: string;
  onClose: () => void;
}) {
  const [expense, setExpense] = useState<Expense | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void loadExpenseAction(campId, expenseId).then((res) => {
      if (!live) return;
      if (res.ok) setExpense(res.data);
      else setLoadError(res.problem.detail ?? "We couldn't load the expense. Try again.");
    });
    return () => {
      live = false;
    };
  }, [campId, expenseId]);
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Record payment for ${reference}`}
      description="Payments can't be more than the outstanding amount."
    >
      {expense ? (
        <PaymentForm campId={campId} expense={expense} timeZone={timeZone} onClose={onClose} />
      ) : loadError ? (
        <Alert variant="destructive" className="bg-destructive-soft">
          <AlertDescription className="text-foreground">{loadError}</AlertDescription>
        </Alert>
      ) : (
        <div role="status" aria-label="Loading the expense" className="space-y-4">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
      )}
    </ResponsiveDialog>
  );
}

function PaymentForm({ campId, expense, timeZone, onClose }: { campId: string; expense: Expense; timeZone: string; onClose: () => void }) {
  const router = useRouter();
  const online = useOnline();
  const formId = useId();
  const [key] = useState(newKey);
  const [alert, setAlert] = useState<string | null>(null);
  const today = localDateInZone(new Date(), timeZone);
  const form = useForm<PaymentValues>({
    resolver: zodResolver(
      paymentSchema({ currency: expense.outstanding.currency, outstandingMinor: expense.outstanding.amountMinor, today }),
    ),
    defaultValues: { amount: "", paidOn: today, method: "bank_transfer", reference: "", receiptId: "" },
  });
  const submit = form.handleSubmit(async (v) => {
    setAlert(null);
    const res = await recordPaymentAction(
      campId,
      expense.id,
      {
        amount: toMoney(v.amount, expense.outstanding.currency),
        paidOn: v.paidOn,
        method: v.method,
        ...(v.reference ? { reference: v.reference } : {}),
      },
      expense.version,
      key,
    );
    if (res.ok) {
      toast.add({ title: "Payment recorded", type: "success" });
      onClose();
      router.refresh();
      return;
    }
    const p = res.problem;
    if (p.status === 409 || p.status === 412) router.refresh();
    const unmapped = applyServerErrors(form, p);
    setAlert(problemMessages[p.code ?? ""] ?? (unmapped.join(" ") || "We couldn't record the payment. Try again."));
  });
  return (
    <form id={formId} onSubmit={submit} noValidate className="space-y-4">
      <p className="text-sm">
        Outstanding: <MoneyText value={expense.outstanding} emphasis />
      </p>
      <BMoneyTextField name="amount" control={form.control} label="Amount" currency={expense.outstanding.currency} />
      <DateField name="paidOn" control={form.control} label="Paid on" disabled={(d) => localDateInZone(d, timeZone) > today} />
      <SelectField name="method" control={form.control} label="Method" options={methodOptions} />
      <TextField name="reference" control={form.control} label="Reference (optional)" />
      {alert ? (
        <Alert variant="destructive" className="bg-destructive-soft">
          <AlertDescription className="text-foreground">{alert}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" className="h-11" onClick={onClose} disabled={form.formState.isSubmitting}>
          Cancel
        </Button>
        <SubmitButton
          className="h-11"
          pending={form.formState.isSubmitting}
          disabled={!online}
          disabledReason={online ? undefined : "You're offline. Connect to record a payment."}
        >
          Record payment
        </SubmitButton>
      </div>
    </form>
  );
}
