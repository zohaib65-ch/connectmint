"use client";

// FIN-06 RolloverFlow: Review (server preview) → Carry over (per line copy and carry-over) → Confirm (typed year
// name). One Idempotency-Key per attempt; 409 rollover_in_progress / 412 refetch the preview and ask again.

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { CheckboxField, SelectField, TextField } from "@/components/forms/fields";
import { MoneyField } from "@/components/forms/fields-advanced";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { StepperHeader } from "@/components/shared/data/StepperHeader";
import { MetaList } from "@/components/shared/display/MetaList";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import type { FiscalYear, RolloverPreview } from "@/lib/api/domains/finance/types";
import { formatInZone } from "@/lib/format/date";
import { previewRolloverAction, rolloverAction } from "../../actions";
import { formatMoney } from "../../labels";
import { problemText, UnmappedAlert, useIdemKey } from "../dashboard/common";

const STEPS = [
  { id: "review", label: "Review" },
  { id: "carry", label: "Carry over" },
  { id: "confirm", label: "Confirm" },
];
const CHANGED = "Allocations changed since you started. Review the updated figures and confirm again.";

type Line = { allocationId: string; copy: boolean; carryOver: string; amount: number | null };
type Values = { lines: Line[]; confirmName: string };

export function RolloverFlow({ campId, year, onClose }: { campId: string; year: FiscalYear; onClose: () => void }) {
  const router = useRouter();
  const formId = useId();
  const preview = useIdemKey();
  const commit = useIdemKey();
  const [step, setStep] = useState(0);
  const [data, setData] = useState<RolloverPreview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [alert, setAlert] = useState<string | null>(null);

  const available = new Map((data?.allocations ?? []).map((a) => [a.allocationId, Math.max(a.balances.available.amountMinor, 0)]));
  const schema = z
    .object({
      lines: z.array(z.object({ allocationId: z.string(), copy: z.boolean(), carryOver: z.string(), amount: z.number().int().nullable() })),
      confirmName: z.string(),
    })
    .superRefine((v, c) => {
      v.lines.forEach((l, i) => {
        if (l.carryOver !== "custom") return;
        const max = available.get(l.allocationId) ?? 0;
        if (l.amount === null || l.amount < 0 || l.amount > max)
          c.addIssue({
            code: "custom",
            path: ["lines", i, "amount"],
            message: `Carry over at most ${formatMoney({ amountMinor: max, currency: year.baseCurrency })}.`,
          });
      });
      if (step === 2 && v.confirmName.trim() !== year.name)
        c.addIssue({ code: "custom", path: ["confirmName"], message: `Type ${year.name} to confirm.` });
    });
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { lines: [], confirmName: "" } });
  const lines = useWatch({ control: form.control, name: "lines" });

  const apply = (res: Awaited<ReturnType<typeof previewRolloverAction>>, message?: string) => {
    preview.renew();
    if (!res.ok) return setLoadError(problemText(res.problem));
    setData(res.data);
    form.reset({
      lines: res.data.allocations.map((a) => ({ allocationId: a.allocationId, copy: true, carryOver: "none", amount: null })),
      confirmName: "",
    });
    if (message) {
      setNotice(message);
      setStep(0);
    }
  };
  const load = async (message?: string) => {
    setLoadError(null);
    setData(null);
    apply(await previewRolloverAction(campId, year.id, preview.key), message);
  };
  useEffect(() => {
    void previewRolloverAction(campId, year.id, preview.key).then((res) => apply(res));
    // Load once when the flow opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const next = async () => {
    if (step === 1 && !(await form.trigger("lines"))) return;
    setStep((s) => Math.min(s + 1, 2));
  };

  const submit = form.handleSubmit(async (v) => {
    if (!data) return;
    if (step < 2) return void (await next());
    setAlert(null);
    const res = await rolloverAction(
      campId,
      year.id,
      {
        previewVersion: data.previewVersion,
        confirmName: v.confirmName.trim(),
        allocations: v.lines.map((l) => ({
          allocationId: l.allocationId,
          copy: l.copy,
          carryOver: l.carryOver as "none" | "all" | "custom",
          ...(l.carryOver === "custom" ? { carryOverAmount: { amountMinor: l.amount ?? 0, currency: year.baseCurrency } } : {}),
        })),
      },
      commit.key,
    );
    if (res.ok) {
      commit.renew();
      toast.add({ title: "Fiscal year rolled over", type: "success" });
      onClose();
      router.push(`?fy=${res.data.openedYear.id}`);
      router.refresh();
      return;
    }
    const p = res.problem;
    if (p.status === 412 || p.code === "version_mismatch" || p.code === "rollover_in_progress") {
      commit.renew();
      await load(CHANGED);
      router.refresh();
      return;
    }
    if (p.code === "confirm_name_mismatch" || p.errors?.some((e) => e.field === "confirmName")) {
      form.setError("confirmName", { message: `Type ${year.name} to confirm.` });
      return;
    }
    setAlert(p.status >= 500 ? "The rollover didn't finish. Nothing was changed. Try again." : problemText(p));
  });

  const pending = form.formState.isSubmitting;
  const carried = (lines ?? []).reduce((n, l) => {
    const max = available.get(l.allocationId) ?? 0;
    return n + (l.carryOver === "all" ? max : l.carryOver === "custom" ? Math.min(l.amount ?? 0, max) : 0);
  }, 0);
  const copied = (data?.allocations ?? []).reduce((n, a, i) => n + (lines?.[i]?.copy ? a.balances.allocated.amountMinor : 0), 0);

  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && !pending && onClose()}
      title={`Roll over ${year.name}`}
      description="Close this year and open the next."
      footer={
        <>
          <Button variant="outline" className="h-11" onClick={() => (step === 0 ? onClose() : setStep(step - 1))} disabled={pending}>
            {step === 0 ? "Cancel" : "Back"}
          </Button>
          {step < 2 ? (
            <Button className="h-11" onClick={next} disabled={!data}>
              Continue
            </Button>
          ) : (
            <SubmitButton form={formId} className="h-11" pending={pending} variant="destructive">
              Roll over {year.name}
            </SubmitButton>
          )}
        </>
      }
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <StepperHeader steps={STEPS} current={step} />
        {notice ? (
          <Alert>
            <AlertDescription>{notice}</AlertDescription>
          </Alert>
        ) : null}
        {loadError ? (
          <Alert variant="destructive" className="bg-destructive-soft">
            <AlertTitle>We couldn&apos;t prepare the rollover</AlertTitle>
            <AlertDescription className="space-y-2">
              <p className="text-foreground">{loadError}</p>
              <Button variant="outline" size="sm" onClick={() => void load()}>
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        ) : !data ? (
          <div role="status" aria-label="Preparing the rollover preview" className="space-y-2">
            <Skeleton className="h-4 w-60" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-4/5" />
          </div>
        ) : step === 0 ? (
          <div className="flex flex-col gap-4">
            <MetaList
              items={[
                { label: "Next year", value: data.nextYear.name },
                {
                  label: "Dates",
                  value: `${formatInZone(data.nextYear.startDate, "date", "UTC")} to ${formatInZone(data.nextYear.endDate, "date", "UTC")}`,
                },
                { label: "Base currency", value: data.nextYear.baseCurrency },
              ]}
            />
            {data.warnings.map((w) => (
              <Alert key={w.code}>
                <AlertDescription>
                  {w.code === "receipts_unreviewed"
                    ? `${w.count} ${w.count === 1 ? "receipt still needs" : "receipts still need"} review.`
                    : `${w.count} undecided ${w.count === 1 ? "request moves" : "requests move"} to ${data.nextYear.name}.`}
                </AlertDescription>
              </Alert>
            ))}
            <section>
              <h3 className="mb-2 text-sm font-semibold">Available by budget line</h3>
              <ul className="divide-y rounded-card border">
                {data.allocations.map((a) => (
                  <li key={a.allocationId} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                    <span className="min-w-0 truncate">
                      {a.committee.name}: {a.name}
                    </span>
                    <MoneyText value={a.balances.available} />
                  </li>
                ))}
              </ul>
            </section>
            {data.movingCommitments.length || data.movingRequests.length ? (
              <section>
                <h3 className="mb-2 text-sm font-semibold">Moving to {data.nextYear.name}</h3>
                <ul className="divide-y rounded-card border text-sm">
                  {data.movingCommitments.map((m) => (
                    <li key={m.expenseId} className="flex justify-between gap-3 px-3 py-2">
                      <span>Commitment {m.reference}</span>
                      <MoneyText value={m.outstanding} />
                    </li>
                  ))}
                  {data.movingRequests.map((m) => (
                    <li key={m.requestId} className="flex justify-between gap-3 px-3 py-2">
                      <span>Request {m.reference}</span>
                      <MoneyText value={m.amount} />
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        ) : step === 1 ? (
          <div className="flex flex-col gap-4">
            {data.allocations.map((a, i) => (
              <fieldset key={a.allocationId} className="flex flex-col gap-3 rounded-card border p-3">
                <legend className="px-1 text-sm font-semibold">
                  {a.committee.name}: {a.name}
                </legend>
                <p className="text-sm text-muted-foreground">
                  Available <MoneyText value={a.balances.available} />
                </p>
                <CheckboxField name={`lines.${i}.copy`} control={form.control} label={`Copy to ${data.nextYear.name}`} />
                <SelectField
                  name={`lines.${i}.carryOver`}
                  control={form.control}
                  label="Carry over"
                  options={[
                    { value: "none", label: "None" },
                    { value: "all", label: "All unspent" },
                    { value: "custom", label: "Custom amount" },
                  ]}
                />
                {lines?.[i]?.carryOver === "custom" ? (
                  <MoneyField name={`lines.${i}.amount`} control={form.control} label="Carry-over amount" currency={year.baseCurrency} />
                ) : null}
              </fieldset>
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <MetaList
              items={[
                { label: "Closing", value: year.name },
                { label: "Opening", value: data.nextYear.name },
                { label: "Copied baselines", value: <MoneyText value={{ amountMinor: copied, currency: year.baseCurrency }} /> },
                { label: "Carried over", value: <MoneyText value={{ amountMinor: carried, currency: year.baseCurrency }} /> },
                { label: "Commitments moving", value: String(data.movingCommitments.length) },
                { label: "Requests moving", value: String(data.movingRequests.length) },
              ]}
            />
            {data.movingCommitments.length ? (
              <section aria-labelledby="rollover-moves">
                <h3 id="rollover-moves" className="mb-1 text-sm font-semibold">
                  What gets cancelled and re-created
                </h3>
                <p className="mb-2 text-sm text-muted-foreground">
                  The unpaid part of each open commitment is cancelled in {year.name} and re-created in {data.nextYear.name}.
                </p>
                <ul className="divide-y rounded-card border text-sm">
                  {data.movingCommitments.map((m) => (
                    <li key={m.expenseId} className="flex flex-col gap-1 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                      <span className="font-medium">{m.reference}</span>
                      <span className="text-muted-foreground">
                        Cancel <MoneyText value={m.outstanding} /> in {year.name}, re-create <MoneyText value={m.outstanding} /> in{" "}
                        {data.nextYear.name}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : (
              <p className="text-sm text-muted-foreground">No open commitments to cancel or re-create.</p>
            )}
            <Separator />
            <p className="text-sm">{year.name} becomes read-only. This can&apos;t be undone.</p>
            <TextField name="confirmName" control={form.control} label={`Type ${year.name} to confirm`} />
          </div>
        )}
        <UnmappedAlert text={alert} />
      </form>
    </ResponsiveDialog>
  );
}
