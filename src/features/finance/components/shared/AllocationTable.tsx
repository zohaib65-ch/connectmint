"use client";

// AllocationTable (FIN-01, FIN-06): budget lines grouped by committee with API subtotals, one DataTable for both
// screens. Optional row link, row actions menu, focused row and a camp total row.

import Link from "next/link";
import type { ReactNode } from "react";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { MetaList } from "@/components/shared/display/MetaList";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { ItemActions, ItemContent, ItemTitle } from "@/components/ui/item";
import type { Allocation, Balances, FinanceSummary } from "@/lib/api/domains/finance/types";
import { balanceBadge } from "../dashboard/Dashboard";

type Row = { kind: "group"; id: string; name: string; balances: Balances } | { kind: "line"; id: string; allocation: Allocation };

export const BALANCE_KEYS: { id: keyof Balances; header: string }[] = [
  { id: "allocated", header: "Allocated" },
  { id: "committed", header: "Committed" },
  { id: "actual", header: "Actual" },
  { id: "available", header: "Available" },
];

export function AllocationTable({
  summary,
  rowHref,
  onRow,
  actions,
  focusId,
  total,
}: {
  summary: FinanceSummary;
  rowHref?: (a: Allocation) => string;
  onRow?: (href: string) => void;
  actions?: (a: Allocation) => ReactNode;
  focusId?: string;
  total?: boolean;
}) {
  const rows: Row[] = summary.subtotals.flatMap((s) => {
    const lines = summary.rows.filter((r) => r.committee.id === s.committeeId);
    return [
      { kind: "group" as const, id: `g-${s.committeeId}`, name: lines[0]?.committee.name ?? "Committee", balances: s.balances },
      ...lines.map((a) => ({ kind: "line" as const, id: a.id, allocation: a })),
    ];
  });
  const name = (a: Allocation) =>
    rowHref ? (
      <Link href={rowHref(a)} className="underline-offset-4 hover:underline" onClick={(e) => e.stopPropagation()}>
        {a.name}
      </Link>
    ) : (
      a.name
    );
  const columns: DataColumn<Row>[] = [
    {
      id: "name",
      header: "Budget line",
      cell: (r) => (r.kind === "group" ? <span className="font-semibold">{r.name}</span> : <span className="pl-4">{name(r.allocation)}</span>),
    },
    ...BALANCE_KEYS.map(
      (k): DataColumn<Row> => ({
        id: k.id,
        header: k.header,
        align: "end",
        cell: (r) =>
          r.kind === "group" ? (
            <MoneyText value={r.balances[k.id]} className="font-semibold" />
          ) : (
            <MoneyText
              value={r.allocation.balances[k.id]}
              emphasis={k.id === "available"}
              className={k.id === "available" && r.allocation.overBudget ? "text-destructive" : undefined}
            />
          ),
      }),
    ),
    { id: "status", header: "Status", cell: (r) => (r.kind === "line" ? balanceBadge(r.allocation) : null) },
    ...(actions
      ? [{ id: "actions", header: <span className="sr-only">Actions</span>, className: "w-12", align: "end" as const, cell: (r: Row) => (r.kind === "line" ? actions(r.allocation) : null) }]
      : []),
  ];
  const footer = total
    ? Object.fromEntries([["name", "Total"], ...BALANCE_KEYS.map((k) => [k.id, <MoneyText key={k.id} value={summary.totals[k.id]} />])])
    : undefined;
  const mobileRow = (r: Row) => {
    if (r.kind === "group")
      return (
        <ItemContent>
          <ItemTitle className="flex w-full justify-between">
            <span>{r.name}</span>
            <MoneyText value={r.balances.available} />
          </ItemTitle>
        </ItemContent>
      );
    const a = r.allocation;
    return (
      <>
        <ItemContent>
          <ItemTitle className="flex w-full items-center justify-between gap-2">
            <span className="truncate">{name(a)}</span>
            {balanceBadge(a)}
          </ItemTitle>
          <p className="text-xl font-semibold tabular">
            <MoneyText value={a.balances.available} className={a.overBudget ? "text-destructive" : undefined} />
            <span className="ml-1 text-xs font-normal text-muted-foreground">available</span>
          </p>
          <MetaList items={BALANCE_KEYS.filter((k) => k.id !== "available").map((k) => ({ label: k.header, value: <MoneyText value={a.balances[k.id]} /> }))} />
        </ItemContent>
        {actions ? <ItemActions>{actions(a)}</ItemActions> : null}
      </>
    );
  };
  return (
    <DataTable
      columns={columns}
      rows={rows}
      getRowId={(r) => r.id}
      footer={footer}
      mobileRow={mobileRow}
      rowClassName={(r) =>
        r.kind === "group" ? "bg-muted/50 hover:bg-muted/50" : focusId === r.allocation.id ? "bg-secondary/50" : undefined
      }
      onRowClick={rowHref && onRow ? (r) => r.kind === "line" && onRow(rowHref(r.allocation)) : undefined}
      caption="Budget lines by committee"
    />
  );
}
