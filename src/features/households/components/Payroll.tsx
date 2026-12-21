"use client";

// M3 Batch 3 payroll for a standalone household (payroll.view + hc.payroll). Pay records per staff member, pay periods
// worked out from timesheets or salary (overtime, bonuses, deductions, advances, net), payments with a receipt, and the
// payroll history with a CSV export. A draft recalculates on every load; approving freezes the figures. Not statutory
// payroll: no tax filing.

import { BanknoteIcon, CalendarPlusIcon, CheckCheckIcon, DownloadIcon, HistoryIcon, PencilIcon, ReceiptIcon, SlidersHorizontalIcon, Trash2Icon, WalletIcon } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { FileDropzone, type UploadedFile } from "@/components/forms/FileDropzone";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { DataTable } from "@/components/shared/data/DataTable";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { DateInput, SelectInput, TextInput, useAdminWrite } from "@/features/admin/components/kit";
import { newKey, PlainSelect } from "@/features/home-connect/components/HcClient";
import { fmtDate, fmtMoney } from "@/features/home-connect/labels";
import { useOnline } from "@/hooks/use-online";
import { standaloneScope } from "@/lib/api/scope";
import type { PayAdjustmentKind, PayLine, PayPeriod, PayrollOverview, Ref, SalaryRecord } from "@/lib/api/domains/household-ops/types";
import { makeUploader } from "@/lib/uploads/upload";
import { addPayAdjustmentAction, approvePayPeriodAction, createPayPeriodAction, recordPaymentAction, removePayAdjustmentAction, saveSalaryAction } from "../actions";
import { csvMoney, downloadCsv } from "../csv";
import { adjustmentKindLabel, fromMinor, payBasisLabel, payCadenceLabel, paymentBadge, paymentMethodLabel, payPeriodBadge, toMinor } from "../labels";
import { SignedFileLink } from "@/features/security/components/SecurityScreens";

type Ctx = { householdId: string; slug: string; currency: string; today: string };
type Tab = "period" | "records" | "history";

const money = (ctx: Ctx, minor: number) => fmtMoney({ amountMinor: minor, currency: ctx.currency });

export function PayrollScreen({ ctx, overview, period, tab }: { ctx: Ctx; overview: PayrollOverview; period: PayPeriod | null; tab: Tab }) {
  const online = useOnline();
  const base = `/homeconnect/${ctx.slug}/payroll`;
  return (
    <div className="grid gap-4">
      {!online ? <OfflineBanner message="You’re offline. Showing payroll as it was when you last loaded it. Changes need a connection." /> : null}
      <NavTabs
        label="Payroll"
        active={tab}
        tabs={[
          { id: "period", label: "Pay periods", href: base },
          { id: "records", label: "Pay records", href: `${base}?tab=records`, count: overview.withoutSalary.length || undefined },
          { id: "history", label: "History", href: `${base}?tab=history` },
        ]}
      />
      {tab === "period" ? <PeriodTab ctx={ctx} overview={overview} period={period} /> : null}
      {tab === "records" ? <RecordsTab ctx={ctx} overview={overview} /> : null}
      {tab === "history" ? <HistoryTab ctx={ctx} overview={overview} /> : null}
    </div>
  );
}

// ---- Pay periods --------------------------------------------------------------------------------------------------

function PeriodTab({ ctx, overview, period }: { ctx: Ctx; overview: PayrollOverview; period: PayPeriod | null }) {
  const online = useOnline();
  const router = useRouter();
  const path = usePathname();
  const approve = useAdminWrite();
  const [creating, setCreating] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [adjusting, setAdjusting] = useState<PayLine | null>(null);
  const [paying, setPaying] = useState<PayLine | null>(null);
  if (!period)
    return (
      <>
        <EmptyState
          icon={WalletIcon}
          title="No pay periods yet"
          description={overview.salaries.length ? "Start a pay period. We work out each person’s pay from their pay record and timesheets." : "Set pay records for your staff first, then start a pay period."}
          action={
            overview.salaries.length ? (
              <Button disabled={!online} onClick={() => setCreating(true)}>
                <CalendarPlusIcon aria-hidden /> Start a pay period
              </Button>
            ) : (
              <Button variant="outline" onClick={() => router.push(`${path}?tab=records`)}>
                Set pay records
              </Button>
            )
          }
        />
        {creating ? <NewPeriodDialog ctx={ctx} onClose={() => setCreating(false)} /> : null}
      </>
    );
  const draft = period.status === "draft";
  const unpaid = period.lines.filter((l) => l.payment.status !== "paid").length;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-64">
          <PlainSelect id="pay-period" label="Pay period" value={period.id} onChange={(v) => router.push(`${path}?period=${v}`)} options={overview.periods.map((p) => ({ value: p.id, label: `${p.label} · ${payPeriodBadge[p.status].label}` }))} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={!online} onClick={() => setCreating(true)}>
            <CalendarPlusIcon aria-hidden /> New pay period
          </Button>
          {draft ? (
            <Button disabled={!online || !period.lines.length} onClick={() => setConfirming(true)}>
              <CheckCheckIcon aria-hidden /> Approve pay
            </Button>
          ) : null}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <StatusBadge {...payPeriodBadge[period.status]} />
        <span>
          {fmtDate(period.from)} to {fmtDate(period.to)}
          {period.approvedBy ? ` · approved by ${period.approvedBy}${period.approvedOn ? ` on ${fmtDate(period.approvedOn)}` : ""}` : ""}
        </span>
      </div>
      <dl className="grid gap-3 sm:grid-cols-3">
        {[
          { label: "Gross pay", value: fmtMoney(period.gross) },
          { label: "Net to pay", value: fmtMoney(period.net) },
          { label: "Paid", value: `${period.paidCount} of ${period.staffCount}` },
        ].map((x) => (
          <div key={x.label} className="rounded-card border bg-card p-4">
            <dt className="text-sm text-muted-foreground">{x.label}</dt>
            <dd className="mt-1 text-xl font-semibold tabular">{x.value}</dd>
          </div>
        ))}
      </dl>
      {draft ? (
        <Alert>
          <AlertDescription>This is a draft. Hours and overtime update from timesheets until you approve it. Approving freezes the figures so you can pay.</AlertDescription>
        </Alert>
      ) : period.status === "approved" && unpaid ? (
        <Alert>
          <AlertDescription>
            {unpaid} payment{unpaid === 1 ? "" : "s"} still to record. Pay each person your usual way, then record it here with a receipt if you have one.
          </AlertDescription>
        </Alert>
      ) : null}
      <DataTable
        rows={period.lines}
        getRowId={(l) => l.staff.id}
        caption={`Pay for ${period.label}`}
        empty={<EmptyState icon={WalletIcon} title="No one in this pay period" description="Only staff with a pay record that covers these dates are included." className="border-0" />}
        columns={[
          { id: "staff", header: "Staff", cell: (l) => <span className="grid"><span className="font-medium">{l.staff.name}</span><span className="text-xs text-muted-foreground">{l.basisNote}</span></span> },
          { id: "hours", header: "Hours", align: "end", hideOnMobile: true, cell: (l) => <span className="tabular">{l.hoursWorked}{l.overtimeHours ? ` (${l.overtimeHours} OT)` : ""}</span> },
          { id: "base", header: "Base", align: "end", hideOnMobile: true, cell: (l) => <span className="tabular">{fmtMoney(l.base)}</span> },
          { id: "ot", header: "Overtime", align: "end", hideOnMobile: true, cell: (l) => <span className="tabular">{fmtMoney(l.overtime)}</span> },
          { id: "bonus", header: "Bonuses", align: "end", hideOnMobile: true, cell: (l) => <span className="tabular">{fmtMoney(l.bonuses)}</span> },
          { id: "less", header: "Deductions and advances", align: "end", hideOnMobile: true, cell: (l) => <span className="tabular">{l.deductions.amountMinor + l.advances.amountMinor ? `−${money(ctx, l.deductions.amountMinor + l.advances.amountMinor)}` : fmtMoney(l.deductions)}</span> },
          { id: "net", header: "Net pay", align: "end", cell: (l) => <span className="font-semibold tabular">{fmtMoney(l.net)}</span> },
          { id: "paid", header: "Payment", cell: (l) => <StatusBadge size="sm" {...paymentBadge[l.payment.status]} /> },
          {
            id: "act",
            header: <span className="sr-only">Actions</span>,
            align: "end",
            cell: (l) =>
              draft ? (
                <Button size="sm" variant="ghost" className="min-h-11" disabled={!online} onClick={() => setAdjusting(l)}>
                  <SlidersHorizontalIcon aria-hidden /> Adjust
                </Button>
              ) : l.payment.status !== "paid" ? (
                <Button size="sm" variant="outline" className="min-h-11" disabled={!online} onClick={() => setPaying(l)}>
                  <BanknoteIcon aria-hidden /> Record payment
                </Button>
              ) : (
                <span className="text-xs text-muted-foreground">
                  {l.payment.paidOn ? fmtDate(l.payment.paidOn) : ""}
                  {l.payment.method ? ` · ${paymentMethodLabel[l.payment.method]}` : ""}
                  {l.payment.receipt ? (
                    <>
                      {" · "}
                      <SignedFileLink url={l.payment.receipt.url} name={l.payment.receipt.name ?? "payment"} label="Receipt" />
                    </>
                  ) : null}
                </span>
              ),
          },
        ]}
        footer={{ staff: <span className="font-medium">Total</span>, net: <span className="font-semibold tabular">{fmtMoney(period.net)}</span> }}
      />
      {creating ? <NewPeriodDialog ctx={ctx} onClose={() => setCreating(false)} /> : null}
      {adjusting ? <AdjustDialog ctx={ctx} period={period} line={adjusting} onClose={() => setAdjusting(null)} /> : null}
      {paying ? <PaymentDialog ctx={ctx} period={period} line={paying} onClose={() => setPaying(null)} /> : null}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Approve pay for ${period.label}?`}
        description={`Net pay of ${fmtMoney(period.net)} for ${period.staffCount} ${period.staffCount === 1 ? "person" : "people"}. The figures are frozen after this and you record each payment.`}
        confirmLabel="Approve pay"
        onConfirm={async () => {
          // Close either way: on a refusal (for example too early) the error toast must not sit behind the dialog.
          await approve.run(() => approvePayPeriodAction(ctx.householdId, period.id, period.version), { success: "Pay approved" });
          return true;
        }}
      />
    </div>
  );
}

const firstOfMonth = (d: string) => `${d.slice(0, 7)}-01`;
const lastOfMonth = (d: string) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)), 0)).toISOString().slice(0, 10);

function NewPeriodDialog({ ctx, onClose }: { ctx: Ctx; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const router = useRouter();
  const path = usePathname();
  const [key] = useState(newKey);
  const nextMonth = lastOfMonth(ctx.today) < ctx.today ? ctx.today : new Date(Date.UTC(Number(ctx.today.slice(0, 4)), Number(ctx.today.slice(5, 7)), 1)).toISOString().slice(0, 10);
  const [from, setFrom] = useState(firstOfMonth(nextMonth));
  const [to, setTo] = useState(lastOfMonth(nextMonth));
  const submit = async () => {
    const r = await run(() => createPayPeriodAction(ctx.householdId, { from, to }, key), { success: "Pay period started", refresh: false });
    if (r) {
      onClose();
      router.push(`${path}?period=${r.id}`);
    }
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Start a pay period"
      description="Usually a calendar month. Approved bonuses waiting for a pay period join this one."
      footer={
        <SubmitButton pending={pending} onClick={submit}>
          Start pay period
        </SubmitButton>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <DateInput id="pp-from" label="First day" value={from} onChange={setFrom} error={errors.from} />
        <DateInput id="pp-to" label="Last day" value={to} onChange={setTo} error={errors.to} />
      </div>
    </ResponsiveDialog>
  );
}

function AdjustDialog({ ctx, period, line, onClose }: { ctx: Ctx; period: PayPeriod; line: PayLine; onClose: () => void }) {
  const add = useAdminWrite();
  const remove = useAdminWrite();
  const [key, setKey] = useState(newKey);
  const [kind, setKind] = useState<PayAdjustmentKind>("deduction");
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [local, setLocal] = useState<string | null>(null);
  // The dialog shows the latest figures from the refreshed period.
  const current = period.lines.find((l) => l.staff.id === line.staff.id) ?? line;
  const submit = async () => {
    const minor = toMinor(amount);
    if (!minor) {
      setLocal("Enter an amount above zero.");
      return;
    }
    setLocal(null);
    const r = await add.run(() => addPayAdjustmentAction(ctx.householdId, period.id, line.staff.id, { kind, label, amountMinor: minor }, key), { success: `${adjustmentKindLabel[kind]} added` });
    if (r) {
      setLabel("");
      setAmount("");
      setKey(newKey());
    }
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Adjust ${line.staff.name.split(" ")[0]}’s pay`}
      description={`Net pay is ${fmtMoney(current.net)}. Bonuses add to gross pay; deductions and advances come off net pay.`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Done
          </Button>
          <SubmitButton pending={add.pending} onClick={submit}>
            Add {adjustmentKindLabel[kind].toLowerCase()}
          </SubmitButton>
        </>
      }
    >
      <div className="grid gap-4">
        {current.adjustments.length ? (
          <ItemGroup className="gap-2">
            {current.adjustments.map((a) => (
              <Item key={a.id} variant="outline" size="sm">
                <ItemContent>
                  <ItemTitle>{a.label}</ItemTitle>
                  <ItemDescription>
                    {adjustmentKindLabel[a.kind]} · {a.kind === "bonus" ? "" : "−"}
                    {fmtMoney(a.amount)}
                    {a.source === "reward" ? " · approved in Rewards" : ""}
                  </ItemDescription>
                </ItemContent>
                {a.source === "manual" ? (
                  <ItemActions>
                    <Button size="icon" variant="ghost" className="size-11" aria-label={`Remove ${a.label}`} disabled={remove.pending} onClick={() => void remove.run(() => removePayAdjustmentAction(ctx.householdId, period.id, line.staff.id, a.id, period.version), { success: "Removed" })}>
                      <Trash2Icon aria-hidden />
                    </Button>
                  </ItemActions>
                ) : null}
              </Item>
            ))}
          </ItemGroup>
        ) : (
          <p className="text-sm text-muted-foreground">No bonuses, deductions or advances yet.</p>
        )}
        <SelectInput id="adj-kind" label="Type" value={kind} onChange={(v) => setKind(v as PayAdjustmentKind)} options={(["bonus", "deduction", "advance"] as const).map((k) => ({ value: k, label: adjustmentKindLabel[k] }))} error={add.errors.kind} />
        <TextInput id="adj-label" label="What it’s for" value={label} onChange={setLabel} maxLength={80} error={add.errors.label} placeholder="For example, Advance for school fees" />
        <TextInput id="adj-amount" label={`Amount (${ctx.currency})`} type="number" value={amount} onChange={setAmount} error={local ?? add.errors.amountMinor} />
      </div>
    </ResponsiveDialog>
  );
}

const RECEIPT_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/heic", "image/webp"];

function PaymentDialog({ ctx, period, line, onClose }: { ctx: Ctx; period: PayPeriod; line: PayLine; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [status, setStatus] = useState<"paid" | "failed">("paid");
  const [paidOn, setPaidOn] = useState(ctx.today);
  const [method, setMethod] = useState<keyof typeof paymentMethodLabel>("bank_transfer");
  const [reference, setReference] = useState("");
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [local, setLocal] = useState<string | null>(null);
  const uploader = useMemo(() => makeUploader(standaloneScope(ctx.householdId), "receipt"), [ctx.householdId]);
  const file = files[0];
  const submit = async () => {
    if (file && (file.status !== "done" || !file.uploadId)) {
      setLocal("Wait for the receipt to finish uploading.");
      return;
    }
    setLocal(null);
    const r = await run(
      () => recordPaymentAction(ctx.householdId, period.id, line.staff.id, { status, paidOn, method, reference: reference || undefined, receipt: file?.uploadId ? { uploadId: file.uploadId, name: file.name } : undefined }, period.version),
      { success: status === "paid" ? "Payment recorded" : "Marked as failed" },
    );
    if (r) onClose();
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Record ${line.staff.name.split(" ")[0]}’s payment`}
      description={`Net pay ${fmtMoney(line.net)} for ${period.label}. CollabMint doesn’t send money: pay them your usual way, then record it here.`}
      footer={
        <SubmitButton pending={pending} onClick={submit} disabled={file?.status === "uploading"}>
          Save payment
        </SubmitButton>
      }
    >
      <div className="grid gap-4">
        <SelectInput id="pay-status" label="Result" value={status} onChange={(v) => setStatus(v as "paid" | "failed")} options={[{ value: "paid", label: "Paid" }, { value: "failed", label: "Payment failed" }]} />
        <div className="grid gap-4 sm:grid-cols-2">
          <DateInput id="pay-date" label={status === "paid" ? "Paid on" : "Tried on"} value={paidOn} onChange={setPaidOn} error={errors.paidOn} />
          <SelectInput id="pay-method" label="Method" value={method} onChange={(v) => setMethod(v as typeof method)} options={Object.entries(paymentMethodLabel).map(([value, label]) => ({ value, label }))} error={errors.method} />
        </div>
        <TextInput id="pay-ref" label="Reference (optional)" value={reference} onChange={setReference} maxLength={60} error={errors.reference} placeholder="Transfer reference or cheque number" />
        <FileDropzone id="pay-receipt" label="Receipt (optional)" accept={RECEIPT_TYPES} maxSizeBytes={15 * 1024 * 1024} maxFiles={1} value={files} onChange={setFiles} uploader={uploader} invalid={Boolean(local || errors.receipt)} />
        {local || errors.receipt ? <p className="text-sm text-destructive">{local ?? errors.receipt}</p> : null}
      </div>
    </ResponsiveDialog>
  );
}

// ---- Pay records --------------------------------------------------------------------------------------------------

function rateText(s: SalaryRecord) {
  const per = s.basis === "hourly" ? "an hour" : s.period === "monthly" ? "a month" : "a week";
  return `${fmtMoney(s.rate)} ${per}`;
}

function RecordsTab({ ctx, overview }: { ctx: Ctx; overview: PayrollOverview }) {
  const online = useOnline();
  const [editing, setEditing] = useState<{ staff: Ref; record?: SalaryRecord } | null>(null);
  return (
    <div className="grid gap-4">
      {overview.withoutSalary.length ? (
        <SectionCard title="No pay record yet">
          <ItemGroup className="gap-2">
            {overview.withoutSalary.map((s) => (
              <Item key={s.id} variant="outline" size="sm">
                <ItemContent>
                  <ItemTitle>{s.name}</ItemTitle>
                  <ItemDescription>Not included in pay periods until you set their pay.</ItemDescription>
                </ItemContent>
                <ItemActions>
                  <Button size="sm" disabled={!online} onClick={() => setEditing({ staff: s })}>
                    Set pay
                  </Button>
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        </SectionCard>
      ) : null}
      <DataTable
        rows={overview.salaries}
        getRowId={(s) => s.staff.id}
        caption="Pay records"
        empty={<EmptyState icon={WalletIcon} title="No pay records yet" description="Set each staff member’s pay: a salary or an hourly rate, and how often you pay them." className="border-0" />}
        columns={[
          { id: "staff", header: "Staff", cell: (s) => <span className="font-medium">{s.staff.name}</span> },
          { id: "basis", header: "Basis", cell: (s) => payBasisLabel[s.basis] },
          { id: "rate", header: "Rate", align: "end", cell: (s) => <span className="tabular">{rateText(s)}</span> },
          { id: "period", header: "Paid", hideOnMobile: true, cell: (s) => payCadenceLabel[s.period] },
          { id: "ot", header: "Overtime", hideOnMobile: true, cell: (s) => `${s.overtimeMultiplier}× over ${s.standardHoursPerWeek} h a week` },
          { id: "from", header: "Since", hideOnMobile: true, cell: (s) => fmtDate(s.effectiveFrom) },
          {
            id: "act",
            header: <span className="sr-only">Actions</span>,
            align: "end",
            cell: (s) => (
              <Button size="sm" variant="ghost" className="min-h-11" disabled={!online} onClick={() => setEditing({ staff: s.staff, record: s })}>
                <PencilIcon aria-hidden /> Change
              </Button>
            ),
          },
        ]}
      />
      {editing ? <SalaryDialog ctx={ctx} staff={editing.staff} record={editing.record} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

function SalaryDialog({ ctx, staff, record, onClose }: { ctx: Ctx; staff: Ref; record?: SalaryRecord; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [basis, setBasis] = useState<"salary" | "hourly">(record?.basis ?? "salary");
  const [rate, setRate] = useState(fromMinor(record?.rate.amountMinor));
  const [period, setPeriod] = useState<keyof typeof payCadenceLabel>(record?.period ?? "monthly");
  const [ot, setOt] = useState(String(record?.overtimeMultiplier ?? 1.5));
  const [hours, setHours] = useState(String(record?.standardHoursPerWeek ?? 40));
  const [from, setFrom] = useState(record?.effectiveFrom ?? ctx.today);
  const [local, setLocal] = useState<Record<string, string>>({});
  const per = basis === "hourly" ? "per hour" : period === "monthly" ? "per month" : "per week";
  const submit = async () => {
    const minor = toMinor(rate);
    const next: Record<string, string> = {};
    if (!minor) next.rateMinor = "Enter a pay rate above zero.";
    if (!(Number(ot) >= 1 && Number(ot) <= 3)) next.overtimeMultiplier = "Use an overtime rate between 1 and 3.";
    if (!(Number(hours) >= 1 && Number(hours) <= 80)) next.standardHoursPerWeek = "Enter between 1 and 80 hours.";
    setLocal(next);
    if (Object.keys(next).length) return;
    const r = await run(() => saveSalaryAction(ctx.householdId, staff.id, { basis, rateMinor: minor!, period, overtimeMultiplier: Number(ot), standardHoursPerWeek: Number(hours), effectiveFrom: from }, record?.version ?? 0), { success: "Pay saved" });
    if (r) onClose();
  };
  const err = (k: string) => local[k] ?? errors[k];
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`${record ? "Change" : "Set"} ${staff.name.split(" ")[0]}’s pay`}
      description="Used to work out each pay period. Hourly pay uses their check-ins; overtime is time over their usual weekly hours."
      footer={
        <SubmitButton pending={pending} onClick={submit}>
          Save pay
        </SubmitButton>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectInput id="sal-basis" label="Paid by" value={basis} onChange={(v) => setBasis(v as "salary" | "hourly")} options={[{ value: "salary", label: "Salary" }, { value: "hourly", label: "The hour" }]} error={errors.basis} />
        <SelectInput id="sal-period" label="Pay period" value={period} onChange={(v) => setPeriod(v as typeof period)} options={Object.entries(payCadenceLabel).map(([value, label]) => ({ value, label }))} error={errors.period} />
        <TextInput id="sal-rate" label={`Rate (${ctx.currency} ${per})`} type="number" value={rate} onChange={setRate} error={err("rateMinor")} />
        <DateInput id="sal-from" label="Starts on" value={from} onChange={setFrom} error={errors.effectiveFrom} />
        <TextInput id="sal-hours" label="Usual hours a week" type="number" value={hours} onChange={setHours} error={err("standardHoursPerWeek")} />
        <TextInput id="sal-ot" label="Overtime rate (×)" type="number" value={ot} onChange={setOt} error={err("overtimeMultiplier")} description="1.5 means time and a half." />
      </div>
    </ResponsiveDialog>
  );
}

// ---- History ------------------------------------------------------------------------------------------------------

function HistoryTab({ ctx, overview }: { ctx: Ctx; overview: PayrollOverview }) {
  const [staff, setStaff] = useState("all");
  const people = [...new Map(overview.history.map((h) => [h.staff.id, h.staff])).values()];
  const rows = staff === "all" ? overview.history : overview.history.filter((h) => h.staff.id === staff);
  const exportCsv = () =>
    downloadCsv(
      `payroll-history-${ctx.today}.csv`,
      ["Pay period", "From", "To", "Staff", "Gross", "Bonuses", "Deductions", "Advances", "Net", "Payment", "Paid on", "Method"],
      rows.map((h) => [h.period, h.from, h.to, h.staff.name, csvMoney(h.gross), csvMoney(h.bonuses), csvMoney(h.deductions), csvMoney(h.advances), csvMoney(h.net), paymentBadge[h.status].label, h.paidOn ?? "", h.method ? paymentMethodLabel[h.method] : ""]),
    );
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-56">
          <PlainSelect id="ph-staff" label="Staff member" value={staff} onChange={setStaff} options={[{ value: "all", label: "Everyone" }, ...people.map((p) => ({ value: p.id, label: p.name }))]} />
        </div>
        <Button variant="outline" disabled={!rows.length} onClick={exportCsv}>
          <DownloadIcon aria-hidden /> Export CSV
        </Button>
      </div>
      <DataTable
        rows={rows}
        getRowId={(h) => `${h.periodId}~${h.staff.id}`}
        caption="Payroll history"
        empty={<EmptyState icon={HistoryIcon} title="No payroll history yet" description="Each pay period you start shows here, with what each person was paid." className="border-0" />}
        columns={[
          { id: "period", header: "Pay period", cell: (h) => <span className="font-medium">{h.period}</span> },
          { id: "staff", header: "Staff", cell: (h) => h.staff.name },
          { id: "gross", header: "Gross", align: "end", hideOnMobile: true, cell: (h) => <span className="tabular">{fmtMoney(h.gross)}</span> },
          { id: "less", header: "Deductions and advances", align: "end", hideOnMobile: true, cell: (h) => <span className="tabular">{money(ctx, h.deductions.amountMinor + h.advances.amountMinor)}</span> },
          { id: "net", header: "Net", align: "end", cell: (h) => <span className="font-semibold tabular">{fmtMoney(h.net)}</span> },
          { id: "status", header: "Payment", cell: (h) => <StatusBadge size="sm" {...paymentBadge[h.status]} /> },
          { id: "paid", header: "Paid on", hideOnMobile: true, cell: (h) => (h.paidOn ? `${fmtDate(h.paidOn)}${h.method ? ` · ${paymentMethodLabel[h.method]}` : ""}` : "—") },
        ]}
        footer={{ period: <span className="font-medium">Total</span>, net: <span className="font-semibold tabular">{money(ctx, rows.reduce((n, h) => n + h.net.amountMinor, 0))}</span> }}
      />
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <ReceiptIcon aria-hidden className="size-4" />
        A record of what you paid. It isn’t a tax filing or a payslip under any country’s payroll law.
      </p>
    </div>
  );
}
