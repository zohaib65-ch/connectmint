"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Building2Icon, DownloadIcon } from "lucide-react";
import { AppChart } from "@/components/shared/charts/AppChart";
import { ChartCard } from "@/components/shared/charts/ChartCard";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatGroup } from "@/components/shared/data/StatGroup";
import { hrefWith } from "@/components/shared/data/url-params";
import { OnlineOnly } from "@/components/shared/gating/OnlineOnly";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import type { ConsolidatedCampRow, ConsolidatedReport } from "@/lib/api/domains/admin/types";
import { formatMoney } from "@/lib/format/money";
import { adminAction } from "../actions";

const n = (v: number) => <span className="tabular-nums">{v.toLocaleString("en-GB")}</span>;
const money = (amountMinor: number, currency: string) => <span className="tabular-nums">{formatMoney({ amountMinor, currency })}</span>;
const monthLabel = (key: string) =>
  new Date(`${key}-01T12:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });

function CampFilter({ report }: { report: ConsolidatedReport }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const shown = new Set(report.camps.map((c) => c.campId));
  const [picked, setPicked] = useState<Set<string>>(shown);
  const apply = () => {
    const all = picked.size === report.available.length;
    router.push(hrefWith(pathname, params, { camps: all ? null : [...picked].join(",") }));
  };
  return (
    <FieldSet className="gap-3">
      <FieldLegend variant="label">Camps in this report</FieldLegend>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {report.available.map((c) => (
          <Field key={c.campId} orientation="horizontal" className="w-auto">
            <Checkbox
              id={`cr-${c.campId}`}
              checked={picked.has(c.campId)}
              onCheckedChange={(on) =>
                setPicked((prev) => {
                  const next = new Set(prev);
                  if (on) next.add(c.campId);
                  else next.delete(c.campId);
                  return next;
                })
              }
            />
            <FieldLabel htmlFor={`cr-${c.campId}`} className="min-h-11 font-normal">
              {c.name}
            </FieldLabel>
          </Field>
        ))}
        <Button variant="outline" className="min-h-11" onClick={apply} disabled={picked.size === 0}>
          Show report
        </Button>
      </div>
      {picked.size === 0 ? <p className="text-sm text-muted-foreground">Choose at least one camp.</p> : null}
    </FieldSet>
  );
}

/** ADM-24 (Enterprise): totals per camp, a camp filter, charts with data tables beside them, and CSV export. */
export function ConsolidatedScreen({ campId, report }: { campId: string; report: ConsolidatedReport }) {
  const [exporting, setExporting] = useState(false);
  const params = useSearchParams();
  const exportCsv = async () => {
    setExporting(true);
    try {
      const r = await adminAction("exportConsolidated", campId, { camps: params.get("camps") ?? undefined });
      if (!r.ok) return toast.add({ title: r.problem.detail ?? "We couldn't export the report. Try again.", type: "error" });
      const url = URL.createObjectURL(new Blob([r.data.csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = r.data.fileName;
      a.click();
      URL.revokeObjectURL(url);
      toast.add({ title: "Report exported", type: "success" });
    } finally {
      setExporting(false);
    }
  };

  if (!report.available.length)
    return (
      <EmptyState
        icon={Building2Icon}
        title="No camps to report on yet"
        description="The consolidated report covers every Enterprise camp you administer. It fills in once you run more than one camp."
      />
    );

  const rows = report.camps;
  const cur = report.totalsCurrency;
  const sum = (pick: (r: ConsolidatedCampRow) => number) => rows.reduce((t, r) => t + pick(r), 0);
  const seats = sum((r) => r.busSeats);
  const names = rows.map((r) => r.name);

  const columns: DataColumn<ConsolidatedCampRow>[] = [
    { id: "name", header: "Camp", cell: (r) => <span className="font-medium">{r.name}</span>, sortable: true, sortValue: (r) => r.name },
    { id: "residents", header: "Residents", align: "end", cell: (r) => n(r.residents), sortable: true, sortValue: (r) => r.residents },
    { id: "households", header: "Households", align: "end", cell: (r) => n(r.households), sortable: true, sortValue: (r) => r.households },
    {
      id: "events",
      header: "Events (90 days)",
      align: "end",
      cell: (r) => n(r.eventsLast90),
      sortable: true,
      sortValue: (r) => r.eventsLast90,
    },
    { id: "upcoming", header: "Upcoming events", align: "end", cell: (r) => n(r.eventsUpcoming), hideOnMobile: true },
    { id: "allocated", header: "Budget", align: "end", cell: (r) => money(r.budgetAllocatedMinor, r.currency), hideOnMobile: true },
    {
      id: "actual",
      header: "Actual",
      align: "end",
      cell: (r) => money(r.budgetActualMinor, r.currency),
      sortable: true,
      sortValue: (r) => r.budgetActualMinor,
    },
    { id: "available", header: "Available", align: "end", cell: (r) => money(r.budgetAvailableMinor, r.currency) },
    {
      id: "open",
      header: "Maintenance open",
      align: "end",
      cell: (r) => n(r.maintenanceOpen),
      sortable: true,
      sortValue: (r) => r.maintenanceOpen,
    },
    { id: "done", header: "Completed (90 days)", align: "end", cell: (r) => n(r.maintenanceCompleted90), hideOnMobile: true },
    {
      id: "bus",
      header: "Bus occupancy",
      align: "end",
      cell: (r) => <span className="tabular-nums">{r.busSeats ? `${r.busOccupancyPct}% (${r.busRiders}/${r.busSeats})` : "No bus"}</span>,
      sortable: true,
      sortValue: (r) => r.busOccupancyPct,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <CampFilter key={rows.map((r) => r.campId).join()} report={report} />
        {rows.length ? (
          <OnlineOnly reason="You're offline. Connect to export the report.">
            <Button className="min-h-11" onClick={exportCsv} disabled={exporting} aria-busy={exporting}>
              <DownloadIcon aria-hidden />
              Export CSV
            </Button>
          </OnlineOnly>
        ) : null}
      </div>

      {!rows.length ? (
        <EmptyState
          icon={Building2Icon}
          title="No camps match this filter"
          description="Choose at least one camp above to see its figures."
        />
      ) : (
        <>
          <StatGroup
            label="Totals across the selected camps"
            stats={[
              { label: "Camps", value: rows.length, href: "#by-camp" },
              { label: "Residents", value: sum((r) => r.residents).toLocaleString("en-GB"), href: "#by-camp" },
              { label: "Households", value: sum((r) => r.households).toLocaleString("en-GB"), href: "#by-camp" },
              { label: "Events (90 days)", value: sum((r) => r.eventsLast90), href: "#by-camp" },
              { label: "Maintenance open", value: sum((r) => r.maintenanceOpen), href: "#by-camp" },
              { label: "Bus occupancy", value: seats ? `${Math.round((sum((r) => r.busRiders) / seats) * 100)}%` : "—", href: "#by-camp" },
            ]}
          />

          <div id="by-camp" className="scroll-mt-20">
            <SectionCard title="By camp">
              <DataTable bare caption="Totals per camp" columns={columns} rows={rows} getRowId={(r) => r.campId} sortMode="client" />
            </SectionCard>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard
              title="Budget against actual"
              description={
                cur ? `Fiscal year to date, ${cur}.` : "Camps use different currencies, so amounts are shown per camp in the table."
              }
              height="clamp(240px, 40vw, 320px)"
            >
              {cur ? (
                <AppChart
                  type="bar"
                  labels={names}
                  datasets={[
                    { label: "Allocated", data: rows.map((r) => r.budgetAllocatedMinor), colorIndex: 0 },
                    { label: "Committed", data: rows.map((r) => r.budgetCommittedMinor), colorIndex: 2 },
                    { label: "Actual", data: rows.map((r) => r.budgetActualMinor), colorIndex: 1 },
                  ]}
                  format={{ kind: "money", currency: cur }}
                  legend
                  ariaLabel={`Budget allocated, committed and actual for ${rows.length} camps`}
                  height="100%"
                />
              ) : (
                <p className="text-sm text-muted-foreground">See the By camp table.</p>
              )}
            </ChartCard>
            <ChartCard title="Bus occupancy" description="Riders as a share of seats this term." height="clamp(240px, 40vw, 320px)">
              <AppChart
                type="bar"
                horizontal
                labels={names}
                datasets={[{ label: "Occupancy", data: rows.map((r) => r.busOccupancyPct), colorIndex: 0 }]}
                format={{ kind: "percent" }}
                ariaLabel={`Bus occupancy for ${rows.length} camps`}
                height="100%"
              />
            </ChartCard>
          </div>

          <ChartCard title="Events held by month" description="Last six months, per camp." height="clamp(240px, 40vw, 320px)">
            <AppChart
              type="line"
              labels={report.months.map(monthLabel)}
              datasets={rows.map((r, i) => ({ label: r.name, data: report.eventsByMonth[i] ?? [], colorIndex: i % 5 }))}
              legend
              ariaLabel={`Events held by month for ${rows.length} camps`}
              height="100%"
            />
          </ChartCard>
          <ChartCard
            title="Maintenance requests by month"
            description="Requests received, last six months, per camp."
            height="clamp(240px, 40vw, 320px)"
          >
            <AppChart
              type="bar"
              labels={report.months.map(monthLabel)}
              datasets={rows.map((r, i) => ({ label: r.name, data: report.maintenanceByMonth[i] ?? [], colorIndex: i % 5 }))}
              legend
              ariaLabel={`Maintenance requests by month for ${rows.length} camps`}
              height="100%"
            />
          </ChartCard>

          <SectionCard title="Monthly figures">
            <DataTable
              bare
              caption="Events held and maintenance requests by month, per camp"
              columns={[
                { id: "month", header: "Month", cell: (m: { key: string; i: number }) => monthLabel(m.key) },
                ...rows.flatMap((r, ci) => [
                  {
                    id: `e-${r.campId}`,
                    header: `${r.name} events`,
                    align: "end" as const,
                    cell: (m: { key: string; i: number }) => n(report.eventsByMonth[ci]?.[m.i] ?? 0),
                  },
                  {
                    id: `m-${r.campId}`,
                    header: `${r.name} maintenance`,
                    align: "end" as const,
                    cell: (m: { key: string; i: number }) => n(report.maintenanceByMonth[ci]?.[m.i] ?? 0),
                  },
                ]),
              ]}
              rows={report.months.map((key, i) => ({ key, i }))}
              getRowId={(m) => m.key}
            />
          </SectionCard>
        </>
      )}
    </div>
  );
}
