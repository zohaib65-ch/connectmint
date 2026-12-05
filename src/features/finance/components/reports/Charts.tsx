"use client";

// FIN-11 Budget vs actual (chart + table) and Trends (line chart + table). Values are the API's integer minor units;
// AppChart and MoneyText format them, so no float arithmetic happens here.

import { ChartCard } from "@/components/shared/charts/ChartCard";
import { AppChart } from "@/components/shared/charts/AppChart";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { Balances, BudgetVsActual, Money, Trends } from "@/lib/api/domains/finance/types";
import { formatInZone } from "@/lib/format/date";
import { formatBasisPoints } from "../../labels";
import { useSetParams } from "../dashboard/common";

type BvaRow = BudgetVsActual["rows"][number];

const GROUPS = [
  { value: "committee", label: "By committee" },
  { value: "category", label: "By category" },
] as const;

const BALANCE_COLUMNS: { id: keyof Balances; header: string }[] = [
  { id: "allocated", header: "Allocated" },
  { id: "committed", header: "Committed" },
  { id: "actual", header: "Actual" },
  { id: "available", header: "Available" },
];

const usedTone = (bp: number) => (bp > 10_000 ? "text-destructive" : bp >= 9_000 ? "text-attention-foreground" : undefined);

function bvaColumns(groupBy: "committee" | "category"): DataColumn<BvaRow>[] {
  return [
    { id: "label", header: groupBy === "committee" ? "Committee" : "Category", cell: (r) => <span className="font-medium">{r.label}</span>, sortable: true, sortValue: (r) => r.label },
    ...BALANCE_COLUMNS.map(
      (c): DataColumn<BvaRow> => ({
        id: c.id,
        header: c.header,
        align: "end",
        sortable: true,
        sortValue: (r) => r.balances[c.id].amountMinor,
        cell: (r) => <MoneyText value={r.balances[c.id]} className={c.id === "available" && r.balances.available.amountMinor < 0 ? "text-destructive" : undefined} />,
      }),
    ),
    { id: "variance", header: "Variance", align: "end", sortable: true, sortValue: (r) => r.variance.amountMinor, cell: (r) => <MoneyText value={r.variance} /> },
    { id: "used", header: "Used", align: "end", sortable: true, sortValue: (r) => r.percentUsed, cell: (r) => <span className={`tabular ${usedTone(r.percentUsed) ?? ""}`}>{formatBasisPoints(r.percentUsed)}</span> },
  ];
}

export function BudgetVsActualView({ data, year, groupBy, canGroup }: { data: BudgetVsActual; year: string; groupBy: "committee" | "category"; canGroup: boolean }) {
  const setParams = useSetParams();
  const currency = data.totals.allocated.currency;
  const noun = groupBy === "committee" ? "committees" : "categories";
  const footer = Object.fromEntries([["label", "Total"], ...BALANCE_COLUMNS.map((c) => [c.id, <MoneyText key={c.id} value={data.totals[c.id] as Money} />])]);
  return (
    <div className="flex flex-col gap-4">
      {canGroup ? (
        <ToggleGroup
          variant="outline"
          aria-label="Group by"
          value={[groupBy]}
          onValueChange={(v: string[]) => v[0] && setParams({ groupBy: v[0] === "committee" ? null : v[0] })}
        >
          {GROUPS.map((g) => (
            <ToggleGroupItem key={g.value} value={g.value} className="min-h-11">
              {g.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      ) : null}
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <ChartCard
          title={`Which ${noun} are close to their budget?`}
          state={data.rows.length ? "ready" : "empty"}
          copy={{ empty: { title: "Nothing to compare yet", description: `Budget vs actual shows here once ${year} has allocations.` } }}
        >
          <AppChart
            type="bar"
            horizontal
            labels={data.rows.map((r) => r.label)}
            datasets={[
              { label: "Allocated", data: data.rows.map((r) => r.balances.allocated.amountMinor) },
              { label: "Actual plus committed", data: data.rows.map((r) => r.balances.actual.amountMinor + r.balances.committed.amountMinor) },
            ]}
            format={{ kind: "money", currency }}
            height={Math.max(180, data.rows.length * 56 + 64)}
            ariaLabel={`Allocated against actual plus committed spending by ${groupBy}. The table lists the figures.`}
          />
        </ChartCard>
        <DataTable columns={bvaColumns(groupBy)} rows={data.rows} getRowId={(r) => r.key} sortMode="client" footer={footer} caption="Budget vs actual" />
      </div>
    </div>
  );
}

type TrendRow = Trends["months"][number];

export function TrendsView({ data, currency }: { data: Trends; currency: string }) {
  const series = [...new Map(data.months.flatMap((m) => m.series.map((s) => [s.committeeId, s.label] as const))).entries()];
  const monthLabel = (m: string) => `${formatInZone(`${m}-01`, "dayMonth", "UTC").replace(/^\d+\s*/, "")} ${m.slice(0, 4)}`;
  const actual = (m: TrendRow, id: string): Money => m.series.find((x) => x.committeeId === id)?.actual ?? { amountMinor: 0, currency };
  const columns: DataColumn<TrendRow>[] = [
    { id: "month", header: "Month", cell: (m) => monthLabel(m.month) },
    ...series.map(([id, label]): DataColumn<TrendRow> => ({ id, header: label, align: "end", cell: (m) => <MoneyText value={actual(m, id)} /> })),
  ];
  return (
    <div className="flex flex-col gap-4">
      <ChartCard
        title="How has monthly spending changed by committee?"
        state={series.length ? "ready" : "empty"}
        copy={{ empty: { title: "No spending yet", description: "Monthly actual spend shows here once payments are recorded." } }}
        height={320}
      >
        <AppChart
          type="line"
          labels={data.months.map((m) => monthLabel(m.month))}
          datasets={series.map(([id, label]) => ({ label, data: data.months.map((m) => actual(m, id).amountMinor) }))}
          format={{ kind: "money", currency }}
          height={320}
          ariaLabel="Monthly actual spending by committee. The table lists the figures."
        />
      </ChartCard>
      {series.length ? <DataTable columns={columns} rows={data.months} getRowId={(m) => m.month} mobile="table" caption="Monthly spending" /> : null}
    </div>
  );
}
