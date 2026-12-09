"use client";

import { EllipsisIcon, ReceiptIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { FilterSheet } from "@/components/shared/data/FilterSheet";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { DateText } from "@/components/shared/display/DateText";
import { MetaLine } from "@/components/shared/display/MetaLine";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useOnline } from "@/hooks/use-online";
import type { ReimbursementFilter, ReimbursementRow } from "@/lib/api/domains/finance/types";
import { requestStatusBadge } from "../../labels";
import { BPaymentDialog } from "../BClient";

const ALL = "__all";

export function ReimbursementList({
  campId,
  base,
  timeZone,
  tab,
  tabs,
  rows,
  page,
  pageSize,
  total,
  full,
  canRequest,
  filtered,
  committees,
}: {
  campId: string;
  base: string;
  timeZone: string;
  tab: ReimbursementFilter;
  tabs: { id: ReimbursementFilter; label: string; count?: number }[];
  rows: ReimbursementRow[];
  page: number;
  pageSize: number;
  total: number;
  full: boolean;
  canRequest: boolean;
  filtered: boolean;
  committees: { id: string; name: string }[];
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const online = useOnline();
  const [paying, setPaying] = useState<ReimbursementRow | null>(null);
  const tabHref = (id: string) => {
    const next = new URLSearchParams(params);
    next.set("status", id);
    next.delete("page");
    return `${pathname}?${next.toString()}`;
  };
  const href = (r: ReimbursementRow) => `${base}/finance/requests/${r.requestId}`;
  const ready = (r: ReimbursementRow) =>
    (r.status === "approved" || r.status === "partially_paid") && r.outstanding.amountMinor > 0 && !!r.expenseId;

  const menu = (r: ReimbursementRow) => (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-11" />}>
        <EllipsisIcon aria-hidden />
        <span className="sr-only">Actions for {r.reference}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-w-72">
        <DropdownMenuItem className="min-h-11" render={<Link href={href(r)} />}>
          Open reimbursement
        </DropdownMenuItem>
        {full && ready(r) ? (
          r.canPay ? (
            <DropdownMenuItem className="min-h-11" disabled={!online} onClick={() => setPaying(r)}>
              Record payment
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem className="min-h-11 flex-col items-start gap-0.5" disabled>
              Record payment
              <span className="text-[13px] text-muted-foreground">
                {r.cannotPayReason?.includes("submitted")
                  ? "You submitted this reimbursement. Someone else needs to pay it."
                  : r.cannotPayReason}
              </span>
            </DropdownMenuItem>
          )
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const columns: DataColumn<ReimbursementRow>[] = [
    {
      id: "reference",
      header: "Reference",
      cell: (r) => (
        <Link href={href(r)} className="font-medium tabular underline-offset-2 hover:underline">
          {r.reference}
        </Link>
      ),
    },
    { id: "submittedBy", header: "Submitted by", cell: (r) => r.submittedBy.name },
    { id: "committee", header: "Committee", cell: (r) => r.committee.name },
    { id: "amount", header: "Amount", align: "end", cell: (r) => <MoneyText value={r.amount} /> },
    { id: "paid", header: "Paid", align: "end", cell: (r) => <MoneyText value={r.paid} /> },
    { id: "outstanding", header: "Outstanding", align: "end", cell: (r) => <MoneyText value={r.outstanding} emphasis /> },
    {
      id: "submittedAt",
      header: "Submitted on",
      cell: (r) => (r.submittedAt ? <DateText value={r.submittedAt} format="date" timeZone={timeZone} /> : "—"),
    },
    { id: "status", header: "Status", cell: (r) => <StatusBadge {...requestStatusBadge[r.status]} size="sm" /> },
    { id: "actions", header: "Actions", align: "end", cell: menu },
  ];

  const newButton = canRequest ? (
    <ButtonLink href={`${base}/finance/requests/new?type=reimbursement`} className="h-11">
      New reimbursement
    </ButtonLink>
  ) : undefined;
  const empty = filtered
    ? { title: "No reimbursements match these filters", description: "Try a different committee." }
    : tab === "ready_to_pay"
      ? { title: "Nothing to pay", description: "Nothing to pay. Approved reimbursements appear here." }
      : !full
        ? {
            title: "No reimbursements yet",
            description: "Your reimbursements show here. You haven't asked to be paid back yet.",
            action: newButton,
          }
        : { title: "No reimbursements here", description: "Reimbursements in this status show here." };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <NavTabs
          label="Reimbursement status"
          active={tab}
          tabs={tabs.map((t) => ({ ...t, href: tabHref(t.id) }))}
          className="overflow-x-auto"
        />
        {committees.length > 1 ? (
          <FilterSheet keys={["committeeId"]}>
            {(d, set) => (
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
            )}
          </FilterSheet>
        ) : null}
      </div>
      <DataTable
        caption="Reimbursements"
        columns={columns}
        rows={rows}
        getRowId={(r) => r.requestId}
        page={page}
        pageSize={pageSize}
        total={total}
        mobileRow={(r) => (
          <div className="flex w-full items-start gap-2">
            <Link href={href(r)} className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="flex items-start justify-between gap-3">
                <span className="font-medium tabular">{r.reference}</span>
                <MoneyText value={r.outstanding} emphasis />
              </span>
              <span className="flex flex-wrap items-center gap-2 text-sm">
                <MetaLine>
                  {r.submittedBy.name}
                  {r.committee.name}
                </MetaLine>
              </span>
              <span>
                <StatusBadge {...requestStatusBadge[r.status]} size="sm" />
              </span>
            </Link>
            {menu(r)}
          </div>
        )}
        empty={<EmptyState icon={ReceiptIcon} title={empty.title} description={empty.description} action={empty.action} />}
      />
      {paying?.expenseId ? (
        <BPaymentDialog
          campId={campId}
          expenseId={paying.expenseId}
          timeZone={timeZone}
          reference={paying.reference}
          onClose={() => setPaying(null)}
        />
      ) : null}
    </div>
  );
}
