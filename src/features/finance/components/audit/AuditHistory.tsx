"use client";

// FIN-10 Audit history: immutable entries with filters (entity, actor, action, dates), entry detail (?entry=) and
// controlled reversals with a mandatory reason. Never optimistic.

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { DownloadIcon, FileSearchIcon, HistoryIcon, Undo2Icon } from "lucide-react";
import { useId, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { DatePicker } from "@/components/forms/fields-advanced";
import { TextareaField } from "@/components/forms/fields";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { FilterSheet } from "@/components/shared/data/FilterSheet";
import { hrefWith } from "@/components/shared/data/url-params";
import { DateText } from "@/components/shared/display/DateText";
import { MetaLine } from "@/components/shared/display/MetaLine";
import { MetaList } from "@/components/shared/display/MetaList";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { AuditEntry, FiscalYear, Money } from "@/lib/api/domains/finance/types";
import type { Problem } from "@/lib/api/problem";
import { formatFromNow } from "@/lib/format/date";
import { reverseEntryAction } from "../../actions";
import { auditActionLabel, auditActionLabels, auditEntityLabels, formatMoney, formatSignedMoney } from "../../labels";
import { newKey, OfflineNotice, problemText, useOffline } from "../CShared";
import { ExportDialog, FiscalYearSelect } from "../dashboard/common";
import { DialogShell, FormAlert } from "../receipts/ReceiptDialogs";

type Ctx = { campId: string; base: string; timeZone: string; fiscalYearId: string };
type Opt = { value: string; label: string };

const shortId = (id: string) => id.replace(/^[a-z]+_?/i, "").slice(-6);

function FilterSelect({ id, label, options, value, onChange }: { id: string; label: string; options: Opt[]; value: string; onChange: (v: string) => void }) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select items={options} value={value || null} onValueChange={(v) => onChange((v as string | null) ?? "")}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue placeholder="Any" />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

export function AuditHeaderActions({ ctx, actors, years }: { ctx: Ctx; actors: Opt[]; years: FiscalYear[] }) {
  const [exporting, setExporting] = useState(false);
  return (
    <span className="flex flex-wrap gap-2">
      {years.length ? <FiscalYearSelect years={years} value={ctx.fiscalYearId} /> : null}
      <FilterSheet keys={["entityType", "entityId", "actorId", "action", "from", "to"]} description="Narrow the audit history.">
        {(d, set) => {
          const badRange = Boolean(d.from && d.to && d.to < d.from);
          return (
            <>
              <FilterSelect
                id="audit-entity"
                label="Record type"
                options={Object.entries(auditEntityLabels).map(([value, label]) => ({ value, label }))}
                value={d.entityType ?? ""}
                onChange={(v) => set("entityType", v)}
              />
              <FilterSelect id="audit-actor" label="Actor" options={actors} value={d.actorId ?? ""} onChange={(v) => set("actorId", v)} />
              <FilterSelect
                id="audit-action"
                label="Action"
                options={Object.entries(auditActionLabels).map(([value, label]) => ({ value, label }))}
                value={d.action ?? ""}
                onChange={(v) => set("action", v)}
              />
              <Field>
                <FieldLabel htmlFor="audit-from">From</FieldLabel>
                <DatePicker id="audit-from" value={d.from} onChange={(v) => set("from", v)} clearable />
              </Field>
              <Field data-invalid={badRange}>
                <FieldLabel htmlFor="audit-to">To</FieldLabel>
                <DatePicker id="audit-to" value={d.to} onChange={(v) => set("to", v)} clearable invalid={badRange} />
                {badRange ? <p className="text-sm text-destructive">The end date must be on or after the start date.</p> : null}
              </Field>
            </>
          );
        }}
      </FilterSheet>
      <Button variant="outline" className="h-11" onClick={() => setExporting(true)} disabled={!ctx.fiscalYearId}>
        <DownloadIcon aria-hidden /> Export
      </Button>
      {exporting ? (
        <ExportDialog
          open
          onOpenChange={(o) => !o && setExporting(false)}
          campId={ctx.campId}
          fiscalYearId={ctx.fiscalYearId}
          options={[{ value: "audit", label: "Audit history", kind: "audit" }]}
        />
      ) : null}
    </span>
  );
}

function recordHref(base: string, e: AuditEntry): string {
  switch (e.entityType) {
    case "expense":
      return `${base}/finance/expenses/${e.entityId}`;
    case "request":
      return `${base}/finance/requests/${e.entityId}`;
    case "receipt":
      return `${base}/finance/receipts?tab=all&receipt=${e.entityId}`;
    case "allocation":
    case "transfer":
    case "rollover":
      return `${base}/finance/allocations`;
    default:
      return `${base}/finance/audit?entityType=${e.entityType}&entityId=${e.entityId}`;
  }
}

function EntryBadges({ e }: { e: AuditEntry }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {e.reversedBy ? <StatusBadge status="cancelled" label="Reversed" size="sm" /> : null}
      {e.reversalOf ? <StatusBadge status="draft" label={`Reversal of #${shortId(e.reversalOf)}`} size="sm" /> : null}
    </span>
  );
}

export function AuditTable({
  ctx,
  rows,
  page,
  pageSize,
  hasMore,
  filtered,
  yearName,
}: {
  ctx: Ctx;
  rows: AuditEntry[];
  page: number;
  pageSize: number;
  hasMore: boolean;
  filtered: boolean;
  yearName: string;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const open = (e: AuditEntry) => hrefWith(pathname, params, { entry: e.id });
  const columns: DataColumn<AuditEntry>[] = [
    {
      id: "when",
      header: "When",
      cell: (e) => (
        <Link href={open(e)} scroll={false} className="underline-offset-2 hover:underline">
          <DateText value={e.occurredAt} format="datetime" timeZone={ctx.timeZone} />
        </Link>
      ),
    },
    { id: "actor", header: "Actor", cell: (e) => e.actor.name },
    { id: "action", header: "Action", cell: (e) => <span className="font-medium">{auditActionLabel(e.action)}</span> },
    {
      id: "record",
      header: "Record",
      cell: (e) => (
        <Link href={recordHref(ctx.base, e)} className="underline underline-offset-2">
          {e.entityReference ?? auditEntityLabels[e.entityType]}
        </Link>
      ),
    },
    { id: "amount", header: "Amount change", align: "end", cell: (e) => (e.amountChange ? <MoneyText value={e.amountChange} signDisplay="exceptZero" /> : null) },
    { id: "reason", header: "Reason", cell: (e) => <span className="line-clamp-2 max-w-64 text-sm text-muted-foreground">{e.reason}</span> },
    { id: "badges", header: "Reversal", cell: (e) => <EntryBadges e={e} /> },
  ];
  const empty = filtered ? (
    <EmptyState
      icon={FileSearchIcon}
      title="No entries match"
      description="No audit entries match these filters."
      action={
        <ButtonLink variant="outline" href={`${ctx.base}/finance/audit`}>
          Clear filters
        </ButtonLink>
      }
    />
  ) : (
    <EmptyState icon={HistoryIcon} title="No finance changes yet" description={`Finance changes are recorded here. Nothing has been recorded for ${yearName} yet.`} />
  );
  return (
    <DataTable
      caption="Finance audit history"
      columns={columns}
      rows={rows}
      getRowId={(e) => e.id}
      page={page}
      pageSize={pageSize}
      total={(page - 1) * pageSize + rows.length + (hasMore ? 1 : 0)}
      empty={empty}
      mobileRow={(e) => (
        <>
          <ItemContent className="min-w-0">
            <ItemTitle>
              <Link href={open(e)} scroll={false}>
                {auditActionLabel(e.action)}
              </Link>
            </ItemTitle>
            <ItemDescription>
              <MetaLine>
                {e.actor.name}
                <DateText value={e.occurredAt} format="datetime" timeZone={ctx.timeZone} />
              </MetaLine>
            </ItemDescription>
            <EntryBadges e={e} />
          </ItemContent>
          <ItemActions>{e.amountChange ? <MoneyText value={e.amountChange} signDisplay="exceptZero" /> : null}</ItemActions>
        </>
      )}
    />
  );
}

const isMoney = (v: unknown): v is Money =>
  typeof v === "object" && v !== null && "amountMinor" in v && "currency" in v && typeof (v as Money).amountMinor === "number";

function show(v: unknown): string {
  if (v === undefined || v === null || v === "") return "None";
  if (isMoney(v)) return formatMoney(v);
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

const label = (key: string) => key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());

type Detail = { ok: true; entry: AuditEntry } | { ok: false; problem: Problem };

export function AuditEntryDialog({ ctx, detail }: { ctx: Ctx; detail: Detail | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const offline = useOffline();
  const [reversing, setReversing] = useState(false);
  if (!detail) return null;
  const close = () => router.push(hrefWith(pathname, params, { entry: null }), { scroll: false });
  const e = detail.ok ? detail.entry : null;
  const keys = e ? [...new Set([...Object.keys(e.before ?? {}), ...Object.keys(e.after ?? {})])] : [];
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && close()} title={e ? auditActionLabel(e.action) : "Audit entry"} description={e ? `Entry #${shortId(e.id)}` : undefined}>
      {e ? (
        <div className="flex flex-col gap-4 pb-2">
          <OfflineNotice message="You're offline. Connect to see audit history." />
          <EntryBadges e={e} />
          <MetaList
            items={[
              { label: "When", value: <DateText value={e.occurredAt} format="datetime" timeZone={ctx.timeZone} /> },
              { label: "Actor", value: e.actor.name },
              {
                label: "Record",
                value: (
                  <Link href={recordHref(ctx.base, e)} className="underline underline-offset-2">
                    {e.entityReference ?? auditEntityLabels[e.entityType]}
                  </Link>
                ),
              },
              ...(e.amountChange ? [{ label: "Amount change", value: <MoneyText value={e.amountChange} signDisplay="exceptZero" /> }] : []),
              ...keys.map((k) => ({
                label: label(k),
                value: (
                  <span>
                    <span className="text-muted-foreground line-through">{show(e.before?.[k])}</span> to {show(e.after?.[k])}
                  </span>
                ),
              })),
              ...(e.reason ? [{ label: "Reason", value: e.reason }] : []),
              { label: "Request id", value: <span className="tabular break-all">{e.requestId}</span> },
              ...(e.reversedBy
                ? [
                    {
                      label: "Reversed by",
                      value: (
                        <Link href={hrefWith(pathname, params, { entry: e.reversedBy.entryId })} scroll={false} className="underline underline-offset-2">
                          Entry #{shortId(e.reversedBy.entryId)}, <DateText value={e.reversedBy.at} format="datetime" timeZone={ctx.timeZone} />
                        </Link>
                      ),
                    },
                  ]
                : []),
              ...(e.reversalOf
                ? [
                    {
                      label: "Reverses",
                      value: (
                        <Link href={hrefWith(pathname, params, { entry: e.reversalOf })} scroll={false} className="underline underline-offset-2">
                          Entry #{shortId(e.reversalOf)}
                        </Link>
                      ),
                    },
                  ]
                : []),
            ]}
          />
          {e.reversible ? (
            e.reversalBlockedReason ? (
              <Tooltip>
                <TooltipTrigger render={<span tabIndex={0} className="w-fit" />}>
                  <Button variant="outline" className="h-11" disabled>
                    <Undo2Icon aria-hidden /> Reverse entry
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{e.reversalBlockedReason}</TooltipContent>
              </Tooltip>
            ) : (
              <Button variant="outline" className="h-11 w-fit" disabled={offline} onClick={() => setReversing(true)}>
                <Undo2Icon aria-hidden /> Reverse entry
              </Button>
            )
          ) : (
            <p className="text-sm text-muted-foreground">
              {e.reversalOf
                ? "A reversal can't itself be reversed."
                : e.reversedBy
                  ? "This entry has already been reversed."
                  : e.entityType === "request"
                    ? "Approval decisions can't be reversed. Cancel the commitment instead."
                    : "This kind of entry can't be reversed."}
            </p>
          )}
          {e.reversible && e.reversalBlockedReason ? <p className="text-sm text-muted-foreground">{e.reversalBlockedReason}</p> : null}
          {reversing ? <ReverseEntryDialog campId={ctx.campId} entry={e} onClose={() => setReversing(false)} /> : null}
        </div>
      ) : detail.ok ? null : detail.problem.status === 403 || detail.problem.status === 404 ? (
        <PermissionDenied reason="Only finance officers and camp admins can see finance audit history." backHref={`${ctx.base}/finance/audit`} backLabel="Back to audit history" />
      ) : (
        <ErrorState title="We couldn't load this entry. Try again." requestId={detail.problem.requestId} onRetry={() => router.refresh()} />
      )}
    </ResponsiveDialog>
  );
}

const reversalSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(10, "Explain why this entry is being reversed. It's kept permanently.")
    .max(500, "Explain why this entry is being reversed. It's kept permanently."),
});

function ReverseEntryDialog({ campId, entry, onClose }: { campId: string; entry: AuditEntry; onClose: () => void }) {
  const router = useRouter();
  const formId = useId();
  const [key] = useState(newKey);
  const [alert, setAlert] = useState<string | null>(null);
  const form = useForm<z.infer<typeof reversalSchema>>({ resolver: zodResolver(reversalSchema), defaultValues: { reason: "" } });
  const target = entry.entityReference ?? auditEntityLabels[entry.entityType].toLowerCase();
  const change = entry.amountChange
    ? `This will add a reversal of ${formatSignedMoney({ amountMinor: -entry.amountChange.amountMinor, currency: entry.amountChange.currency })} to ${target}.`
    : `This will add a compensating entry that undoes this change to ${target}.`;
  const submit = form.handleSubmit(async (v) => {
    setAlert(null);
    const res = await reverseEntryAction(campId, entry.id, v.reason.trim(), key);
    if (res.ok) {
      toast.add({ title: "Entry reversed", type: "success" });
      onClose();
      router.refresh();
      return;
    }
    if (res.problem.code === "already_reversed") {
      const current = res.problem.current as AuditEntry | undefined;
      const name = res.problem.detail?.split(" already")[0] ?? "Someone";
      const when = current?.reversedBy ? ` ${formatFromNow(current.reversedBy.at).toLowerCase()}` : "";
      toast.add({ title: "Already reversed", description: `${name} reversed this entry${when}.`, type: "error" });
      onClose();
      router.refresh();
      return;
    }
    const unmapped = applyServerErrors(form, res.problem);
    setAlert(unmapped.length ? unmapped.join(" ") : problemText(res.problem));
  });
  return (
    <DialogShell title="Reverse entry" description={change} formId={formId} pending={form.formState.isSubmitting} submitLabel="Reverse entry" destructive onClose={onClose}>
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <Alert className="bg-muted">
          <AlertDescription className="text-foreground">The original entry stays in the history. The reversal is a new, linked entry.</AlertDescription>
        </Alert>
        <TextareaField name="reason" control={form.control} label="Reversal reason" rows={3} />
        <FormAlert text={alert} />
      </form>
    </DialogShell>
  );
}
