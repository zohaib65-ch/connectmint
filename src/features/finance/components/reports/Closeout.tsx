"use client";

// FIN-11 Closeout: scope picker (Camp / Committee / Event) and ReconciliationPanel (checks, totals, blocking items,
// sign-off). Sign-off waits for the server; 409 reconciliation_blocked refetches and explains.

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ScaleIcon } from "lucide-react";
import { useId, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { SelectField, TextareaField } from "@/components/forms/fields";
import { ComboboxField } from "@/components/forms/fields-choice";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { MetaList } from "@/components/shared/display/MetaList";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { toast } from "@/components/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Reconciliation, ReconciliationScope } from "@/lib/api/domains/finance/types";
import { formatInZone } from "@/lib/format/date";
import { signOffAction } from "../../actions";
import { reconciliationCheckLabels } from "../../labels";
import { problemText, UnmappedAlert, useIdemKey, useSetParams } from "../dashboard/common";

type Opt = { id: string; name: string };

export type CloseoutProps = {
  campId: string;
  base: string;
  timeZone: string;
  fiscalYearId: string;
  yearName: string;
  scopes: ReconciliationScope[];
  committees: Opt[];
  events: Opt[];
  scope?: ReconciliationScope;
  scopeId?: string;
  reconciliation: Reconciliation | null;
  canSignOff: boolean;
};

const pickerSchema = z
  .object({ scope: z.string().min(1, "Choose what to reconcile."), scopeId: z.string() })
  .superRefine((v, c) => {
    if (v.scope === "committee" && !v.scopeId) c.addIssue({ code: "custom", path: ["scopeId"], message: "Choose a committee." });
    if (v.scope === "event" && !v.scopeId) c.addIssue({ code: "custom", path: ["scopeId"], message: "Choose an event." });
  });
type PickerValues = z.input<typeof pickerSchema>;

const scopeLabels: Record<ReconciliationScope, string> = { camp: "Camp", committee: "Committee", event: "Event" };

function ScopePicker(p: CloseoutProps) {
  const setParams = useSetParams();
  const form = useForm<PickerValues>({
    resolver: zodResolver(pickerSchema),
    defaultValues: { scope: p.scope ?? (p.scopes.length === 1 ? p.scopes[0]! : ""), scopeId: p.scopeId ?? "" },
  });
  const scope = useWatch({ control: form.control, name: "scope" });
  const options = scope === "committee" ? p.committees : scope === "event" ? p.events : [];
  const submit = form.handleSubmit((v) => setParams({ scope: v.scope, scopeId: v.scope === "camp" ? null : v.scopeId }));
  return (
    <form noValidate onSubmit={submit} className="grid items-start gap-3 rounded-card border bg-card p-4 shadow-card sm:grid-cols-[200px_minmax(0,1fr)_auto]">
      <SelectField name="scope" control={form.control} label="Scope" options={p.scopes.map((s) => ({ value: s, label: scopeLabels[s] }))} placeholder="Choose a scope" />
      {scope === "committee" || scope === "event" ? (
        <ComboboxField
          key={scope}
          name="scopeId"
          control={form.control}
          label={scope === "committee" ? "Committee" : "Event"}
          placeholder={scope === "committee" ? "Search committees" : "Search events"}
          options={options.map((o) => ({ value: o.id, label: o.name }))}
        />
      ) : (
        <span className="hidden sm:block" />
      )}
      <Button type="submit" className="h-11 sm:mt-[1.625rem]">
        Reconcile
      </Button>
    </form>
  );
}

function SignOffDialog({ p, rec, onClose }: { p: CloseoutProps; rec: Reconciliation; onClose: () => void }) {
  const router = useRouter();
  const formId = useId();
  const { key, renew } = useIdemKey();
  const [alert, setAlert] = useState<string | null>(null);
  const schema = z.object({ note: z.string().trim().max(1000, "Keep the note under 1,000 characters.") });
  const form = useForm<z.input<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { note: "" } });
  const pending = form.formState.isSubmitting;
  const submit = form.handleSubmit(async (v) => {
    setAlert(null);
    const res = await signOffAction(
      p.campId,
      {
        fiscalYearId: p.fiscalYearId,
        scope: rec.scope.type,
        ...(rec.scope.id ? { scopeId: rec.scope.id } : {}),
        ...(v.note.trim() ? { note: v.note.trim() } : {}),
        reconciliationVersion: rec.reconciliationVersion,
      },
      key,
    );
    if (res.ok) {
      renew();
      toast.add({ title: "Closeout signed off", type: "success" });
      onClose();
      router.refresh();
      return;
    }
    if (res.problem.code === "reconciliation_blocked" || res.problem.status === 409) {
      renew();
      onClose();
      toast.add({ title: "Closeout not signed off", description: "New activity was recorded since you loaded this report. Review the updated checks.", type: "error" });
      router.refresh();
      return;
    }
    setAlert(problemText(res.problem));
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && !pending && onClose()}
      title={`Sign off ${rec.scope.label}?`}
      description={`This records that ${rec.scope.label} reconciles for ${p.yearName}.${rec.scope.type === "event" ? " The event moves on from financial closeout." : ""}`}
      footer={
        <>
          <Button variant="outline" className="h-11" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <SubmitButton form={formId} className="h-11" pending={pending}>
            Sign off closeout
          </SubmitButton>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextareaField name="note" control={form.control} label="Note (optional)" rows={3} />
        <UnmappedAlert text={alert} />
      </form>
    </ResponsiveDialog>
  );
}

function blockingHref(base: string, item: Reconciliation["blockingItems"][number]) {
  if (item.type === "commitment") return `${base}/finance/expenses/${item.id}`;
  if (item.type === "reimbursement") return `${base}/finance/requests/${item.id}`;
  return `${base}/finance/receipts?tab=all&receipt=${item.id}`;
}
const blockingType = { commitment: "Commitment", reimbursement: "Reimbursement", receipt: "Receipt" } as const;

export function Closeout(p: CloseoutProps) {
  const [signing, setSigning] = useState(false);
  const rec = p.reconciliation;
  return (
    <div className="flex flex-col gap-4">
      <ScopePicker {...p} />
      {!rec ? (
        <EmptyState icon={ScaleIcon} title="Choose what to reconcile" description="Pick the camp, a committee or an event to see its closeout checks." />
      ) : (
        <ReconciliationPanel p={p} rec={rec} onSignOff={() => setSigning(true)} />
      )}
      {signing && rec ? <SignOffDialog p={p} rec={rec} onClose={() => setSigning(false)} /> : null}
    </div>
  );
}

function ReconciliationPanel({ p, rec, onSignOff }: { p: CloseoutProps; rec: Reconciliation; onSignOff: () => void }) {
  const t = rec.totals;
  const nothing =
    rec.blockingItems.length === 0 && [t.committedAtApproval, t.paid, t.refunded, t.cancelled, t.outstanding].every((m) => m.amountMinor === 0);
  if (nothing)
    return <EmptyState icon={ScaleIcon} title="Nothing to reconcile" description={`There's nothing to reconcile for ${rec.scope.label} in ${p.yearName}.`} />;
  const n = rec.blockingItems.length;
  const allPass = n === 0 && rec.checks.every((c) => c.passed || c.key === "exchange_variance");
  const signButton = p.canSignOff && !rec.signOff ? (
    n > 0 ? (
      <Tooltip>
        <TooltipTrigger render={<span tabIndex={0} className="inline-flex" />}>
          <Button disabled className="h-11">
            Sign off closeout
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          {n} {n === 1 ? "item still needs" : "items still need"} attention
        </TooltipContent>
      </Tooltip>
    ) : (
      <Button className="h-11" onClick={onSignOff}>
        Sign off closeout
      </Button>
    )
  ) : null;
  return (
    <section aria-labelledby="rec-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="rec-heading" className="text-lg font-semibold">
          {rec.scope.label}
        </h2>
        <div className="flex flex-col items-start gap-1 sm:items-end">
          {signButton}
          {p.canSignOff && !rec.signOff && n > 0 ? (
            <span className="text-sm text-muted-foreground">
              {n} {n === 1 ? "item still needs" : "items still need"} attention
            </span>
          ) : null}
        </div>
      </div>
      {rec.signOff ? (
        <Alert>
          <AlertTitle>Signed off</AlertTitle>
          <AlertDescription>
            <MetaList
              items={[
                { label: "By", value: rec.signOff.by.name },
                { label: "When", value: formatInZone(rec.signOff.at, "datetime", p.timeZone) },
                ...(rec.signOff.note ? [{ label: "Note", value: rec.signOff.note }] : []),
              ]}
            />
          </AlertDescription>
        </Alert>
      ) : allPass ? (
        <Alert className="border-success bg-success-soft">
          <AlertDescription className="text-foreground">Everything reconciles. You can sign off this closeout.</AlertDescription>
        </Alert>
      ) : null}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className="rounded-card border bg-card p-4 shadow-card" aria-labelledby="checks-heading">
          <h3 id="checks-heading" className="mb-3 text-base">
            Checks
          </h3>
          <ItemGroup>
            {rec.checks.map((c) => (
              <Item key={c.key} size="sm" variant="muted">
                <ItemContent>
                  <ItemTitle className="flex w-full items-center justify-between gap-2">
                    {c.key === "actuals_match" ? "Actuals match payments" : reconciliationCheckLabels[c.key]}
                    {c.key === "exchange_variance" ? (
                      <MoneyText value={t.exchangeVariance} signDisplay="exceptZero" />
                    ) : (
                      <StatusBadge size="sm" status={c.passed ? "completed" : "rejected"} label={c.passed ? "Passed" : "Needs attention"} />
                    )}
                  </ItemTitle>
                  <ItemDescription>{c.detail}</ItemDescription>
                </ItemContent>
              </Item>
            ))}
          </ItemGroup>
        </section>
        <section className="rounded-card border bg-card p-4 shadow-card" aria-labelledby="totals-heading">
          <h3 id="totals-heading" className="mb-3 text-base">
            Totals
          </h3>
          <MetaList
            items={[
              { label: "Committed at approval", value: <MoneyText value={t.committedAtApproval} /> },
              { label: "Paid", value: <MoneyText value={t.paid} /> },
              { label: "Refunded", value: <MoneyText value={t.refunded} /> },
              { label: "Cancelled", value: <MoneyText value={t.cancelled} /> },
              { label: "Outstanding", value: <MoneyText value={t.outstanding} emphasis /> },
              { label: "Exchange variance", value: <MoneyText value={t.exchangeVariance} signDisplay="exceptZero" /> },
            ]}
          />
        </section>
      </div>
      {n > 0 ? (
        <section aria-labelledby="blocking-heading">
          <h3 id="blocking-heading" className="mb-2 text-base">
            Needs attention
          </h3>
          <ItemGroup>
            {rec.blockingItems.map((b) => (
              <Item key={`${b.type}:${b.id}`} variant="outline" render={<Link href={blockingHref(p.base, b)} />}>
                <ItemContent>
                  <ItemTitle className="flex w-full items-center justify-between gap-2">
                    <span>
                      {blockingType[b.type]} {b.reference}
                    </span>
                    {b.amount ? <MoneyText value={b.amount} /> : null}
                  </ItemTitle>
                  <ItemDescription>{b.fix}</ItemDescription>
                </ItemContent>
              </Item>
            ))}
          </ItemGroup>
        </section>
      ) : null}
    </section>
  );
}
