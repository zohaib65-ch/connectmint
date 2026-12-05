"use client";

// FIN-04 New request or reimbursement (and editing a draft or a request with changes requested). Never optimistic:
// Save draft and Submit request wait for the server. Route preview and conversion quotes come from the API.

import { zodResolver } from "@hookform/resolvers/zod";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { SelectField, TextareaField, TextField } from "@/components/forms/fields";
import { DateField } from "@/components/forms/fields-advanced";
import { ComboboxField, RadioCardField } from "@/components/forms/fields-choice";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { ApprovalTimeline } from "@/components/shared/data/timelines";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { mainSideGrid } from "@/components/shared/layout-classes";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type {
  Allocation,
  ExchangeQuote,
  FinanceLimits,
  FinanceRequest,
  RequestPreview,
  RequestType,
} from "@/lib/api/domains/finance/types";
import { formatInZone, localDateInZone } from "@/lib/format/date";
import { createRequestAction, previewRequestAction, quoteAction, submitRequestAction, updateRequestAction } from "../../actions";
import { approverRoleLabels, formatMoney, formatRate } from "../../labels";
import { fromMinorUnits, requestSchema, toMinorUnits, toMoney, type RequestValues } from "../../schemas";
import { BMoneyTextField, newKey } from "../BClient";
import { ReceiptsField, type SavedReceipt } from "./ReceiptsField";

const NONE = "__none";

const typeOptions = [
  { value: "spending", title: "Spending request", description: "Get approval before you spend" },
  { value: "reimbursement", title: "Reimbursement", description: "Get paid back for something you bought" },
];

export function RequestForm({
  campId,
  base,
  timeZone,
  meName,
  limits,
  baseCurrency,
  currencies,
  allocations,
  fiscalYearName,
  yearClosed,
  events,
  request,
  presetType,
}: {
  campId: string;
  base: string;
  timeZone: string;
  meName: string;
  limits: FinanceLimits;
  baseCurrency: string;
  currencies: string[];
  allocations: Allocation[];
  fiscalYearName: string;
  yearClosed: boolean;
  events: { id: string; title: string; committeeId?: string }[];
  request: FinanceRequest | null;
  presetType?: RequestType;
}) {
  const router = useRouter();
  const online = useOnline();
  const today = localDateInZone(new Date(), timeZone);
  const remaining = limits.spendingLimit?.remaining;
  const [keys] = useState(() => ({ create: newKey(), update: newKey(), submit: newKey() }));
  const [alert, setAlert] = useState<string | null>(null);
  const [receipts, setReceipts] = useState<SavedReceipt[]>(
    () =>
      request?.receipts.map((r) => ({
        id: r.id,
        fileName: r.fileName,
        vendor: r.vendor,
        receiptDate: r.receiptDate,
        amount: r.amount,
        ...(r.duplicate ? { duplicateNote: r.duplicate.reason ?? "Possible duplicate" } : {}),
      })) ?? [],
  );

  const schema = useMemo(
    () =>
      requestSchema({
        baseCurrency,
        ...(remaining ? { remainingLimitMinor: remaining.amountMinor } : {}),
        receiptsRequired: limits.requireReceiptsForReimbursement,
        today,
      }).superRefine((v, ctx) => {
        if (v.description.trim().length > 0 && v.description.trim().length < 10)
          ctx.addIssue({ code: "custom", path: ["description"], message: "Describe what the money is for so approvers can decide." });
        if (v.type === "spending" && v.payee.trim().length < 2)
          ctx.addIssue({ code: "custom", path: ["payee"], message: "Enter who will be paid." });
      }),
    [baseCurrency, remaining, limits.requireReceiptsForReimbursement, today],
  );

  const scopes = limits.requestScopes.map((s) => s.committee);
  const form = useForm<RequestValues>({
    resolver: zodResolver(schema),
    defaultValues: request
      ? {
          type: request.type,
          committeeId: request.committee.id,
          allocationId: request.allocation.id,
          title: request.title,
          description: request.description,
          amount: fromMinorUnits(request.amount.amountMinor, request.amount.currency),
          currency: request.amount.currency,
          lineItems: request.lineItems.map((l) => ({
            description: l.description,
            amount: fromMinorUnits(l.amount.amountMinor, l.amount.currency),
          })),
          payee: request.payee ?? "",
          neededBy: request.neededBy ?? "",
          eventId: request.event?.id ?? NONE,
          receiptIds: request.receipts.map((r) => r.id),
          submit: false,
        }
      : {
          type: presetType ?? ("" as RequestType),
          committeeId: scopes.length === 1 ? scopes[0]!.id : "",
          allocationId: "",
          title: "",
          description: "",
          amount: "",
          currency: baseCurrency,
          lineItems: [],
          payee: "",
          neededBy: "",
          eventId: NONE,
          receiptIds: [],
          submit: false,
        },
  });
  const lines = useFieldArray({ control: form.control, name: "lineItems" });
  const [type, committeeId, allocationId, amount, currency] = useWatch({
    control: form.control,
    name: ["type", "committeeId", "allocationId", "amount", "currency"],
  });

  // Keep receiptIds in step with saved receipts.
  useEffect(() => {
    form.setValue(
      "receiptIds",
      receipts.map((r) => r.id),
      { shouldDirty: true, shouldValidate: form.formState.isSubmitted },
    );
  }, [receipts, form]);

  // Reset the budget line when the committee changes and the line no longer belongs to it.
  const lineOptions = allocations.filter((a) => a.committee.id === committeeId);
  useEffect(() => {
    if (allocationId && !allocations.some((a) => a.id === allocationId && a.committee.id === committeeId))
      form.setValue("allocationId", "");
  }, [committeeId, allocationId, allocations, form]);
  const allocation = allocations.find((a) => a.id === allocationId);

  const amountMinor = currency ? toMinorUnits(amount ?? "", currency) : null;
  const validAmount = amountMinor !== null && amountMinor > 0;

  // ApprovalRoutePreview, debounced 500ms after committee, line, type or amount change.
  const [preview, setPreview] = useState<{ data: RequestPreview | null; loading: boolean }>({ data: null, loading: false });
  const seq = useRef(0);
  useEffect(() => {
    if (!type || !committeeId || !allocationId || !validAmount) return;
    const n = ++seq.current;
    const t = window.setTimeout(async () => {
      setPreview((p) => ({ ...p, loading: true }));
      const res = await previewRequestAction(campId, {
        type: type as RequestType,
        committeeId,
        allocationId,
        amount: { amountMinor: amountMinor!, currency },
      });
      if (n === seq.current) setPreview({ data: res.ok ? res.data : null, loading: false });
    }, 500);
    return () => window.clearTimeout(t);
  }, [campId, type, committeeId, allocationId, amountMinor, currency, validAmount]);

  // Conversion quote when the currency differs from base.
  const [quote, setQuote] = useState<{ q: ExchangeQuote | null; missing: boolean }>({ q: null, missing: false });
  useEffect(() => {
    if (!currency || currency === baseCurrency || !validAmount) return;
    let live = true;
    const t = window.setTimeout(async () => {
      const res = await quoteAction(campId, { from: currency, to: baseCurrency, amountMinor: amountMinor!, date: today });
      if (!live) return;
      setQuote(res.ok ? { q: res.data, missing: false } : { q: null, missing: res.problem.code === "rate_missing" });
    }, 500);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [campId, currency, baseCurrency, amountMinor, validAmount, today]);
  const foreign = !!currency && currency !== baseCurrency && validAmount;

  const overLimit = !!remaining && currency === baseCurrency && validAmount && amountMinor! > remaining.amountMinor;
  const previewOverLimit = preview.data?.warnings.some((w) => w.code === "above_spending_limit") ?? false;
  const limitReason =
    overLimit || previewOverLimit
      ? `This is above your remaining spending limit of ${remaining ? formatMoney(remaining) : "your delegation"}. Lower the amount or ask the camp admin to raise your limit.`
      : undefined;
  const offlineReason = online ? undefined : "You're offline. Connect to save or submit this request.";
  const closedReason = yearClosed ? `${fiscalYearName} is closed. New requests go to the open year.` : undefined;

  const send = (submit: boolean) =>
    form.handleSubmit(
      async (v) => {
        setAlert(null);
        const payload = {
          committeeId: v.committeeId,
          allocationId: v.allocationId,
          title: v.title.trim(),
          description: v.description.trim(),
          amount: toMoney(v.amount, v.currency),
          lineItems: v.lineItems.map((l) => ({ description: l.description.trim(), amount: toMoney(l.amount, v.currency) })),
          ...(v.type === "spending" && v.payee ? { payee: v.payee.trim() } : {}),
          ...(v.neededBy ? { neededBy: v.neededBy } : {}),
          ...(v.eventId && v.eventId !== NONE ? { eventId: v.eventId } : {}),
          receiptIds: receipts.map((r) => r.id),
        };
        let res;
        if (request) {
          res = await updateRequestAction(campId, request.id, payload, request.version, keys.update);
          if (res.ok && submit) res = await submitRequestAction(campId, request.id, res.data.version, keys.submit);
        } else {
          res = await createRequestAction(campId, { ...payload, type: v.type as RequestType, submit }, keys.create);
        }
        if (res.ok) {
          toast.add({
            title: submit ? (request?.status === "changes_requested" ? "Request resubmitted" : "Request submitted") : "Draft saved",
            type: "success",
          });
          form.reset(v);
          router.push(`${base}/finance/requests/${res.data.id}`);
          return;
        }
        const p = res.problem;
        if (p.code === "spending_limit_exceeded") {
          form.setError("amount", {
            type: "server",
            message: `This is above your remaining spending limit${remaining ? ` of ${formatMoney(remaining)}` : ""}. Lower the amount or ask the camp admin to raise your limit.`,
          });
          form.setFocus("amount");
          return;
        }
        if (p.code === "rate_missing") {
          form.setError("currency", {
            type: "server",
            message: `No exchange rate for ${v.currency} on ${formatInZone(today, "date", "UTC")}. Ask a finance officer to add one.`,
          });
          return;
        }
        if (p.code === "receipts_required") {
          form.setError("receiptIds", { type: "server", message: "Add at least one receipt for a reimbursement." });
          return;
        }
        if (p.status === 412 || p.status === 409) {
          setAlert(
            p.status === 412
              ? "This request changed while you were editing it. Reload to see the latest version."
              : (p.detail ?? "This request can't be saved right now."),
          );
          router.refresh();
          return;
        }
        if (p.status === 422) {
          const unmapped = applyServerErrors(form, p);
          setAlert(unmapped.length ? unmapped.join(" ") : null);
          return;
        }
        if (p.status === 403) {
          setAlert(p.detail ?? "You can't create finance requests for this committee.");
          return;
        }
        setAlert("We couldn't submit your request. Your details are still here. Try again.");
      },
      () => setAlert(null),
    )();

  const pending = form.formState.isSubmitting;
  const disabledReason = offlineReason ?? closedReason;
  const eventOptions = [
    { value: NONE, label: "No linked event" },
    ...events.filter((e) => !e.committeeId || e.committeeId === committeeId).map((e) => ({ value: e.id, label: e.title })),
  ];
  const committeeOptions = scopes.map((c) => ({ value: c.id, label: c.name }));
  const receiptError = form.formState.errors.receiptIds?.message;

  const limitNotice = limits.spendingLimit ? (
    <Alert className={limitReason ? "bg-destructive-soft" : "bg-info-soft"}>
      <AlertTitle>Spending limit</AlertTitle>
      <AlertDescription className="text-foreground">
        Your spending limit is <MoneyText value={limits.spendingLimit.limit} />. You&apos;ve used{" "}
        <MoneyText value={limits.spendingLimit.used} />; <MoneyText value={limits.spendingLimit.remaining} emphasis /> remains until{" "}
        {formatInZone(limits.spendingLimit.periodEnd, "date", "UTC")}.
      </AlertDescription>
    </Alert>
  ) : null;

  const routeCard = (
    <SectionCard title="Approval route">
      {!type || !committeeId || !allocationId || !validAmount ? (
        <p className="text-sm text-muted-foreground">
          Choose the type, committee, budget line and amount to see who will approve this request.
        </p>
      ) : preview.loading && !preview.data ? (
        <div role="status" aria-label="Loading the approval route" className="space-y-2">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-4 w-40" />
        </div>
      ) : preview.data ? (
        <div className="space-y-3">
          <p className="text-sm">
            This request goes to: {preview.data.route.map((s) => approverRoleLabels[s.approverRole]).join(", then ")}.
          </p>
          <ApprovalTimeline
            stages={preview.data.route.map((s) => ({
              id: String(s.index),
              label: approverRoleLabels[s.approverRole] + (s.required > 1 ? ` (${s.required} approvals)` : ""),
              state: "upcoming" as const,
            }))}
            timeZone={timeZone}
          />
          <p className="text-sm">
            Available after approval: <MoneyText value={preview.data.availableAfter} emphasis />
          </p>
          {preview.data.warnings.map((w) => (
            <Alert
              key={w.code}
              className={w.code === "would_overdraw" || w.code === "above_spending_limit" ? "bg-destructive-soft" : "bg-attention-soft"}
            >
              <AlertDescription className="text-foreground">{w.message}</AlertDescription>
            </Alert>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">We couldn&apos;t preview the route. It&apos;s worked out when you submit.</p>
      )}
    </SectionCard>
  );

  return (
    <div className="pb-24 lg:pb-0">
      {request?.status === "changes_requested" && request.latestChangeRequest ? (
        <Alert className="mb-4 bg-attention-soft">
          <AlertTitle>{request.latestChangeRequest.by.name} asked for changes</AlertTitle>
          <AlertDescription className="text-foreground">&ldquo;{request.latestChangeRequest.comment}&rdquo;</AlertDescription>
        </Alert>
      ) : null}
      {closedReason ? (
        <Alert variant="destructive" className="mb-4 bg-destructive-soft">
          <AlertDescription className="text-foreground">{closedReason}</AlertDescription>
        </Alert>
      ) : null}
      <div className={mainSideGrid}>
        <form
          className="flex max-w-[720px] min-w-0 flex-col gap-6"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            form.setValue("submit", true);
            void send(true);
          }}
        >
          {limitNotice ? <div className="lg:hidden">{limitNotice}</div> : null}
          {request ? (
            <p className="text-sm text-muted-foreground">Type: {request.type === "spending" ? "Spending request" : "Reimbursement"}</p>
          ) : (
            <RadioCardField name="type" control={form.control} label="Request type" options={typeOptions} />
          )}
          {committeeOptions.length > 7 ? (
            <ComboboxField name="committeeId" control={form.control} label="Committee" options={committeeOptions} />
          ) : (
            <SelectField name="committeeId" control={form.control} label="Committee" options={committeeOptions} />
          )}
          {committeeId && lineOptions.length === 0 ? (
            <Alert className="bg-attention-soft">
              <AlertDescription className="text-foreground">
                {scopes.find((c) => c.id === committeeId)?.name ?? "This committee"} has no budget lines in {fiscalYearName}. Ask your
                finance officer to add one.
              </AlertDescription>
            </Alert>
          ) : (
            <SelectField
              name="allocationId"
              control={form.control}
              label="Budget line"
              options={lineOptions.map((a) => ({ value: a.id, label: a.name }))}
              description={
                allocation ? (
                  <span>
                    Available now: <MoneyText value={allocation.balances.available} />
                  </span>
                ) : undefined
              }
            />
          )}
          <TextField name="title" control={form.control} label="Title" placeholder="Sports day medals" />
          <TextareaField name="description" control={form.control} label="Description" />
          <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
            <BMoneyTextField
              name="amount"
              control={form.control}
              label="Amount"
              currency={currency}
              description={
                foreign ? (
                  quote.missing ? (
                    <span className="text-destructive">
                      No exchange rate for {currency} on {formatInZone(today, "date", "UTC")}. Ask a finance officer to add one.
                    </span>
                  ) : quote.q ? (
                    <span>
                      About <MoneyText value={quote.q.converted} /> at {formatRate(quote.q.rate, currency, baseCurrency)} on{" "}
                      {formatInZone(quote.q.effectiveOn, "date", "UTC")}
                    </span>
                  ) : undefined
                ) : limitReason ? (
                  <span className="text-destructive">{limitReason}</span>
                ) : undefined
              }
            />
            <SelectField
              name="currency"
              control={form.control}
              label="Currency"
              options={currencies.map((c) => ({ value: c, label: c }))}
            />
          </div>

          <fieldset className="space-y-3">
            <legend className="text-sm font-medium">Line items (optional)</legend>
            {lines.fields.map((f, i) => (
              <div key={f.id} className="grid items-end gap-2 sm:grid-cols-[1fr_160px_auto]">
                <TextField name={`lineItems.${i}.description`} control={form.control} label={`Line ${i + 1}`} />
                <BMoneyTextField name={`lineItems.${i}.amount`} control={form.control} label="Amount" currency={currency} />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11"
                  aria-label={`Remove line ${i + 1}`}
                  onClick={() => lines.remove(i)}
                >
                  <Trash2Icon aria-hidden />
                </Button>
              </div>
            ))}
            {form.formState.errors.lineItems?.message ? (
              <p className="text-sm text-destructive">{form.formState.errors.lineItems.message}</p>
            ) : null}
            {form.formState.errors.lineItems?.root?.message ? (
              <p className="text-sm text-destructive">{form.formState.errors.lineItems.root.message}</p>
            ) : null}
            <Button
              type="button"
              variant="outline"
              className="h-11"
              onClick={() => lines.append({ description: "", amount: "" })}
              disabled={lines.fields.length >= 20}
            >
              <PlusIcon aria-hidden />
              Add line item
            </Button>
          </fieldset>

          {type === "reimbursement" ? (
            <Field>
              <FieldLabel htmlFor="payee-ro">Payee</FieldLabel>
              <Input id="payee-ro" value={meName} readOnly aria-readonly className="h-11" />
            </Field>
          ) : (
            <TextField name="payee" control={form.control} label="Payee" />
          )}
          <DateField
            name="neededBy"
            control={form.control}
            label="Needed by (optional)"
            disabled={(d) => localDateInZone(d, timeZone) < today}
          />
          {events.length ? (
            <SelectField name="eventId" control={form.control} label="Linked event (optional)" options={eventOptions} />
          ) : null}

          <Field data-invalid={receiptError ? true : undefined}>
            <FieldLabel htmlFor="receiptIds">Receipts{type === "reimbursement" ? "" : " (optional)"}</FieldLabel>
            <ReceiptsField
              campId={campId}
              currency={currency || baseCurrency}
              timeZone={timeZone}
              saved={receipts}
              onChange={setReceipts}
              error={receiptError}
              disabled={!online}
            />
          </Field>

          {alert ? (
            <Alert variant="destructive" className="bg-destructive-soft">
              <AlertDescription className="text-foreground">{alert}</AlertDescription>
            </Alert>
          ) : null}

          <div className="fixed inset-x-0 bottom-[calc(var(--bottom-nav-height,0px))] z-20 border-t bg-background/95 p-3 backdrop-blur md:static md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
            <div className="flex items-start gap-2 md:flex-row-reverse md:justify-end">
              <SubmitButton
                className="h-11 w-full md:w-auto"
                pending={pending && form.getValues("submit")}
                disabled={!!limitReason || pending}
                disabledReason={disabledReason}
              >
                {request?.status === "changes_requested" ? "Resubmit request" : "Submit request"}
              </SubmitButton>
              <Button
                type="button"
                variant="secondary"
                className="h-11"
                disabled={pending || !!disabledReason}
                onClick={() => {
                  form.setValue("submit", false);
                  void send(false);
                }}
              >
                Save draft
              </Button>
              {form.formState.isDirty ? (
                <ConfirmDialog
                  trigger={
                    <Button type="button" variant="ghost" className="hidden h-11 md:inline-flex">
                      Cancel
                    </Button>
                  }
                  title="Discard this request?"
                  description="Your changes haven't been saved."
                  confirmLabel="Discard"
                  tone="destructive"
                  onConfirm={() => router.back()}
                />
              ) : (
                <Button type="button" variant="ghost" className="hidden h-11 md:inline-flex" onClick={() => router.back()}>
                  Cancel
                </Button>
              )}
            </div>
            {limitReason ? <p className="mt-1 text-[13px] text-muted-foreground">{limitReason}</p> : null}
          </div>
        </form>
        <aside className="hidden flex-col gap-4 lg:sticky lg:top-20 lg:flex">
          {limitNotice}
          {routeCard}
        </aside>
      </div>
      <div className="mt-6 lg:hidden">{routeCard}</div>
    </div>
  );
}
