"use client";

import { InboxIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { DatePicker } from "@/components/forms/fields-advanced";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { FilterSheet } from "@/components/shared/data/FilterSheet";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { DateText } from "@/components/shared/display/DateText";
import { MetaLine } from "@/components/shared/display/MetaLine";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Field, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { ApprovalView, RequestSummary } from "@/lib/api/domains/finance/types";
import { approverRoleLabels, requestStatusBadge, requestTypeLabels } from "../../labels";
import { CurrencyAmount } from "../BShared";

export const APPROVAL_FILTER_KEYS = ["type", "committeeId", "minAmount", "maxAmount", "submittedFrom", "submittedTo"];

const ALL = "__all";

function CantApprove({ reason }: { reason?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            tabIndex={0}
            className="inline-flex rounded-full focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          />
        }
      >
        <StatusBadge status="draft" label="Can't approve" size="sm" />
      </TooltipTrigger>
      <TooltipContent>{reason ?? "You can't approve this request."}</TooltipContent>
    </Tooltip>
  );
}

function RowStatus({ r, view }: { r: RequestSummary; view: ApprovalView }) {
  return (
    <span className="flex flex-wrap gap-1">
      <StatusBadge {...requestStatusBadge[r.status]} size="sm" />
      {view !== "decided" && !r.canDecide ? <CantApprove reason={r.cannotDecideReason} /> : null}
    </span>
  );
}

export function ApprovalQueue({
  base,
  timeZone,
  view,
  tabs,
  rows,
  page,
  pageSize,
  total,
  filtered,
  baseCurrency,
  committees,
}: {
  base: string;
  timeZone: string;
  view: ApprovalView;
  tabs: { id: ApprovalView; label: string; count?: number }[];
  rows: RequestSummary[];
  page: number;
  pageSize: number;
  total: number;
  filtered: boolean;
  baseCurrency: string;
  committees: { id: string; name: string }[];
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const tabHref = (id: ApprovalView) => {
    const next = new URLSearchParams(params);
    next.set("view", id);
    next.delete("page");
    return `${pathname}?${next.toString()}`;
  };
  const clearHref = (() => {
    const next = new URLSearchParams(params);
    for (const k of [...APPROVAL_FILTER_KEYS, "page"]) next.delete(k);
    return `${pathname}?${next.toString()}`;
  })();
  const href = (r: RequestSummary) => `${base}/finance/requests/${r.id}`;
  const step = (r: RequestSummary) => (r.currentStep ? approverRoleLabels[r.currentStep.approverRole] : "No step waiting");

  const columns: DataColumn<RequestSummary>[] = [
    {
      id: "reference",
      header: "Reference",
      cell: (r) => (
        <Link href={href(r)} className="font-medium tabular underline-offset-2 hover:underline">
          {r.reference}
        </Link>
      ),
    },
    { id: "type", header: "Type", cell: (r) => requestTypeLabels[r.type] },
    { id: "committee", header: "Committee", cell: (r) => r.committee.name },
    { id: "submittedBy", header: "Submitted by", cell: (r) => r.submittedBy.name },
    {
      id: "amount",
      header: "Amount",
      align: "end",
      cell: (r) => <CurrencyAmount amount={r.amount} baseAmount={r.baseAmount} className="items-end" />,
    },
    { id: "step", header: "Current step", cell: step },
    {
      id: "waiting",
      header: "Waiting since",
      cell: (r) => (r.waitingSince ? <DateText value={r.waitingSince} format="relative" timeZone={timeZone} /> : "—"),
    },
    { id: "status", header: "Status", cell: (r) => <RowStatus r={r} view={view} /> },
  ];

  const empty = filtered
    ? {
        title: "No requests match these filters",
        description: "Try fewer filters or a wider amount or date range.",
        action: (
          <ButtonLink href={clearHref} variant="outline" className="h-11">
            Clear filters
          </ButtonLink>
        ),
      }
    : view === "mine"
      ? {
          title: "Nothing is waiting for you",
          description: "Requests that need your decision show here. Nothing is waiting for you right now.",
          action: (
            <ButtonLink href={`${base}/finance`} variant="outline" className="h-11">
              Open budget
            </ButtonLink>
          ),
        }
      : view === "pending"
        ? { title: "No pending requests", description: "No requests are waiting for a decision." }
        : { title: "No decisions yet", description: "Requests you approve, reject or send back show here. You haven't decided any yet." };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <NavTabs label="Approval views" active={view} tabs={tabs.map((t) => ({ ...t, href: tabHref(t.id) }))} className="overflow-x-auto" />
        <FilterSheet keys={APPROVAL_FILTER_KEYS} description={`Amounts are in ${baseCurrency}, the base currency.`}>
          {(d, set) => (
            <>
              <Field>
                <FieldLabel htmlFor="f-type">Type</FieldLabel>
                <Select
                  items={[
                    { value: ALL, label: "All types" },
                    ...Object.entries(requestTypeLabels).map(([value, label]) => ({ value, label })),
                  ]}
                  value={d.type || ALL}
                  onValueChange={(v) => set("type", v === ALL ? "" : String(v))}
                >
                  <SelectTrigger id="f-type" className="w-full">
                    <SelectValue placeholder="Choose one" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>All types</SelectItem>
                    {Object.entries(requestTypeLabels).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel htmlFor="f-committee">Committee</FieldLabel>
                <Select
                  items={[{ value: ALL, label: "All committees" }, ...committees.map((c) => ({ value: c.id, label: c.name }))]}
                  value={d.committeeId || ALL}
                  onValueChange={(v) => set("committeeId", v === ALL ? "" : String(v))}
                >
                  <SelectTrigger id="f-committee" className="w-full">
                    <SelectValue placeholder="Choose one" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>All committees</SelectItem>
                    {committees.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              {(["minAmount", "maxAmount"] as const).map((k) => (
                <Field key={k}>
                  <FieldLabel htmlFor={`f-${k}`}>{k === "minAmount" ? "Minimum amount" : "Maximum amount"}</FieldLabel>
                  <InputGroup>
                    <InputGroupAddon>
                      <InputGroupText>{baseCurrency}</InputGroupText>
                    </InputGroupAddon>
                    <InputGroupInput placeholder="0.00"
                      id={`f-${k}`}
                      inputMode="decimal"
                      className="tabular"
                      value={d[k] ?? ""}
                      onChange={(e) => set(k, e.target.value)}
                    />
                  </InputGroup>
                </Field>
              ))}
              <Field>
                <FieldLabel htmlFor="f-from">Submitted from</FieldLabel>
                <DatePicker id="f-from" value={d.submittedFrom || undefined} onChange={(v) => set("submittedFrom", v)} clearable />
              </Field>
              <Field>
                <FieldLabel htmlFor="f-to">Submitted to</FieldLabel>
                <DatePicker id="f-to" value={d.submittedTo || undefined} onChange={(v) => set("submittedTo", v)} clearable />
              </Field>
            </>
          )}
        </FilterSheet>
      </div>
      <DataTable
        caption="Finance requests"
        columns={columns}
        rows={rows}
        getRowId={(r) => r.id}
        page={page}
        pageSize={pageSize}
        total={total}
        mobileRow={(r) => (
          <Link href={href(r)} className="flex w-full min-w-0 flex-col gap-1">
            <span className="flex items-start justify-between gap-3">
              <span className="font-medium tabular">{r.reference}</span>
              <CurrencyAmount amount={r.amount} baseAmount={r.baseAmount} emphasis className="items-end text-right" />
            </span>
            <span className="text-sm">
              <MetaLine>
                {r.committee.name}
                {step(r)}
              </MetaLine>
            </span>
            <span className="flex flex-wrap items-center gap-2">
              <RowStatus r={r} view={view} />
              {r.waitingSince ? (
                <span className="text-[13px] text-muted-foreground">
                  Waiting <DateText value={r.waitingSince} format="relative" timeZone={timeZone} />
                </span>
              ) : null}
            </span>
          </Link>
        )}
        empty={<EmptyState icon={InboxIcon} title={empty.title} description={empty.description} action={empty.action} />}
      />
    </div>
  );
}
