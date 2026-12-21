"use client";

// Reports and analytics: attendance, labour cost (approved hours × rates, with overtime), task completion and service
// profitability, each a Chart.js chart beside a DataTable with CSV export. Filters: date range and location. Business
// Enterprise adds a consolidated comparison across every location.

import { useState, type ReactNode } from "react";
import { DownloadIcon } from "lucide-react";
import { AppChart } from "@/components/shared/charts/AppChart";
import { ChartCard } from "@/components/shared/charts/ChartCard";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatGroup } from "@/components/shared/data/StatGroup";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { Button } from "@/components/ui/button";
import { DateInput, FilterSelect, Toolbar, useParamNav } from "@/features/admin/components/kit";
import { addDays, fmtDate } from "@/features/home-connect/labels";
import { downloadCsv } from "@/features/households/csv";
import type { Business, BusinessAnalytics } from "@/lib/api/domains/businesses/types";
import { fromMinor, hoursLabel } from "../labels";
import { moneyOf } from "./SalesBits";

const h = (m: number) => Math.round((m / 60) * 10) / 10;
const wk = (d: string) => fmtDate(d, "dayMonth");

function Csv({ name, header, rows }: { name: string; header: string[]; rows: (string | number)[][] }) {
  return rows.length ? (
    <Button size="sm" variant="outline" onClick={() => downloadCsv(name, header, rows)}>
      <DownloadIcon aria-hidden />
      CSV
    </Button>
  ) : null;
}

export function AnalyticsScreen({ business: b, data: d, locationParam, consolidatedGate, today }: { business: Business; data: BusinessAnalytics; locationParam?: string; consolidatedGate: ReactNode; today: string }) {
  const nav = useParamNav(`/business/${b.slug}/reports`, { from: d.range.from, to: d.range.to, location: locationParam });
  const [from, setFrom] = useState(d.range.from);
  const [to, setTo] = useState(d.range.to);
  const file = (n: string) => `${b.slug}-${n}-${d.range.from}-to-${d.range.to}.csv`;
  const preset = (days: number) => nav({ from: addDays(today, -days), to: addDays(today, -1) });
  const a = d.attendance;
  const scheduled = a.rows.reduce((n, r) => n + r.scheduledMinutes, 0);
  const worked = a.rows.reduce((n, r) => n + r.workedMinutes, 0);
  const late = a.rows.reduce((n, r) => n + r.late, 0);
  const empty = !a.rows.length && !d.tasks.rows.length;

  const attCols: DataColumn<BusinessAnalytics["attendance"]["rows"][number]>[] = [
    { id: "name", header: "Person", sortable: true, sortValue: (r) => r.name, cell: (r) => <span className="font-medium">{r.name}</span> },
    { id: "sched", header: "Scheduled", align: "end", sortable: true, sortValue: (r) => r.scheduledMinutes, cell: (r) => hoursLabel(r.scheduledMinutes), hideOnMobile: true },
    { id: "worked", header: "Worked", align: "end", sortable: true, sortValue: (r) => r.workedMinutes, cell: (r) => hoursLabel(r.workedMinutes) },
    { id: "ot", header: "Overtime", align: "end", sortable: true, sortValue: (r) => r.overtimeMinutes, cell: (r) => (r.overtimeMinutes ? hoursLabel(r.overtimeMinutes) : "–"), hideOnMobile: true },
    { id: "late", header: "Late", align: "end", sortable: true, sortValue: (r) => r.late, cell: (r) => r.late || "–" },
    { id: "missed", header: "Missed", align: "end", sortable: true, sortValue: (r) => r.missed, cell: (r) => <span className={r.missed ? "text-destructive" : undefined}>{r.missed || "–"}</span> },
    { id: "pct", header: "Attendance", align: "end", sortable: true, sortValue: (r) => r.attendancePct, cell: (r) => `${r.attendancePct}%` },
  ];
  const taskCols: DataColumn<BusinessAnalytics["tasks"]["rows"][number]>[] = [
    { id: "name", header: "Person", sortable: true, sortValue: (r) => r.name, cell: (r) => <span className="font-medium">{r.name}</span> },
    { id: "done", header: "Done", align: "end", sortable: true, sortValue: (r) => r.done, cell: (r) => r.done },
    { id: "open", header: "Open", align: "end", sortable: true, sortValue: (r) => r.open, cell: (r) => r.open },
    { id: "overdue", header: "Overdue", align: "end", sortable: true, sortValue: (r) => r.overdue, cell: (r) => <span className={r.overdue ? "text-destructive" : undefined}>{r.overdue || "–"}</span> },
    { id: "ontime", header: "On time", align: "end", sortable: true, sortValue: (r) => r.onTimePct, cell: (r) => `${r.onTimePct}%` },
  ];
  return (
    <div className="space-y-6">
      <Toolbar>
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full sm:w-56">
            <DateInput id="an-from" label="From" value={from} onChange={setFrom} />
          </div>
          <div className="w-full sm:w-56">
            <DateInput id="an-to" label="To" value={to} onChange={setTo} />
          </div>
          <Button variant="outline" onClick={() => nav({ from, to })} disabled={!from || !to || from > to}>
            Apply
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="ghost" onClick={() => preset(7)}>Last 7 days</Button>
          <Button size="sm" variant="ghost" onClick={() => preset(30)}>Last 30 days</Button>
        </div>
        {b.locations.length > 1 ? <FilterSelect label="Location" value={locationParam ?? "all"} onChange={(v) => nav({ location: v === "all" ? undefined : v })} options={[{ value: "all", label: "All your locations" }, ...b.locations.map((l) => ({ value: l.id, label: l.name }))]} /> : null}
      </Toolbar>
      <p className="text-sm text-muted-foreground">
        {fmtDate(d.range.from, "long")} to {fmtDate(d.range.to, "long")}
        {d.location ? ` · ${b.locations.find((l) => l.id === d.location)?.name}` : ""}. Hours and pay count approved timesheets only.
      </p>
      <StatGroup
        label="Report summary"
        stats={[
          { label: "Hours worked", value: hoursLabel(worked), hint: scheduled ? `${Math.round((worked / scheduled) * 100)}% of scheduled` : "Nothing scheduled", href: "#attendance" },
          { label: "Late clock-ins", value: late, hint: `${a.rows.length} people`, href: "#attendance" },
          ...(d.labour ? [{ label: "Labour cost", value: moneyOf(b, d.labour.total.amountMinor), hint: "Approved hours × rates", href: "#labour" }] : []),
          { label: "Task completion", value: `${d.tasks.completionPct}%`, hint: `${d.tasks.rows.reduce((n, r) => n + r.done, 0)} done`, href: "#tasks" },
        ]}
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <section id="attendance" className="space-y-3">
          <ChartCard title="Attendance" description="Scheduled against worked hours, by week." state={empty ? "empty" : "ready"} actions={<Csv name={file("attendance")} header={["Person", "Scheduled hours", "Worked hours", "Overtime hours", "Late", "Missed", "Attendance %"]} rows={a.rows.map((r) => [r.name, h(r.scheduledMinutes), h(r.workedMinutes), h(r.overtimeMinutes), r.late, r.missed, r.attendancePct])} />}>
            <AppChart type="bar" ariaLabel="Scheduled and worked hours by week" format={{ kind: "hours" }} labels={a.byWeek.map((x) => wk(x.week))} datasets={[{ label: "Scheduled", data: a.byWeek.map((x) => h(x.scheduledMinutes)), colorIndex: 1 }, { label: "Worked", data: a.byWeek.map((x) => h(x.workedMinutes)), colorIndex: 0 }]} legend />
          </ChartCard>
          <DataTable columns={attCols} rows={a.rows} getRowId={(r) => r.memberId} sortMode="client" caption="Attendance by person" empty={<p className="p-4 text-sm text-muted-foreground">No shifts in this range.</p>} />
        </section>
        {d.labour ? (
          <section id="labour" className="space-y-3">
            <ChartCard title="Labour cost" description={`Approved hours × each person's rate, overtime included. Total ${moneyOf(b, d.labour.total.amountMinor)}.`} state={d.labour.rows.length ? "ready" : "empty"} actions={<Csv name={file("labour")} header={["Person", "Hours", "Overtime hours", "Rate", "Cost", "Currency"]} rows={d.labour.rows.map((r) => [r.name, h(r.approvedMinutes), h(r.overtimeMinutes), fromMinor(r.rate.amountMinor), fromMinor(r.cost.amountMinor), r.cost.currency])} />}>
              <AppChart type="line" ariaLabel="Labour cost by week" format={{ kind: "money", currency: b.currency }} labels={d.labour.byWeek.map((x) => wk(x.week))} datasets={[{ label: "Labour cost", data: d.labour.byWeek.map((x) => x.cost.amountMinor) }]} />
            </ChartCard>
            <DataTable
              columns={[
                { id: "name", header: "Person", sortable: true, sortValue: (r) => r.name, cell: (r) => <span className="font-medium">{r.name}</span> },
                { id: "hours", header: "Hours", align: "end", sortable: true, sortValue: (r) => r.approvedMinutes, cell: (r) => hoursLabel(r.approvedMinutes) },
                { id: "ot", header: "Overtime", align: "end", cell: (r) => (r.overtimeMinutes ? hoursLabel(r.overtimeMinutes) : "–"), hideOnMobile: true },
                { id: "rate", header: "Rate", align: "end", cell: (r) => <span><MoneyText value={r.rate} />/h</span>, hideOnMobile: true },
                { id: "cost", header: "Cost", align: "end", sortable: true, sortValue: (r) => r.cost.amountMinor, cell: (r) => <MoneyText value={r.cost} /> },
              ]}
              rows={d.labour.rows}
              getRowId={(r) => r.memberId}
              sortMode="client"
              caption="Labour cost by person"
              empty={<p className="p-4 text-sm text-muted-foreground">No approved hours in this range.</p>}
            />
          </section>
        ) : null}
        <section id="tasks" className="space-y-3">
          <ChartCard title="Task completion" description={`${d.tasks.completionPct}% of tasks created in this range are done.`} state={d.tasks.byWeek.some((x) => x.created || x.completed) ? "ready" : "empty"} actions={<Csv name={file("tasks")} header={["Person", "Done", "Open", "Overdue", "On time %"]} rows={d.tasks.rows.map((r) => [r.name, r.done, r.open, r.overdue, r.onTimePct])} />}>
            <AppChart type="bar" ariaLabel="Tasks created and completed by week" labels={d.tasks.byWeek.map((x) => wk(x.week))} datasets={[{ label: "Created", data: d.tasks.byWeek.map((x) => x.created), colorIndex: 1 }, { label: "Completed", data: d.tasks.byWeek.map((x) => x.completed), colorIndex: 0 }]} legend />
          </ChartCard>
          <DataTable columns={taskCols} rows={d.tasks.rows} getRowId={(r) => r.name} sortMode="client" caption="Tasks by person" empty={<p className="p-4 text-sm text-muted-foreground">No tasks in this range.</p>} />
        </section>
        {d.profitability ? (
          <section id="profitability" className="space-y-3">
            <ChartCard title="Service profitability" description="Revenue against labour and expenses, per service." state={d.profitability.rows.length ? "ready" : "empty"} actions={<Csv name={file("profitability")} header={["Service", "Jobs", "Revenue", "Labour", "Expenses", "Margin", "Margin %", "Currency"]} rows={d.profitability.rows.map((r) => [r.service, r.jobs, fromMinor(r.revenue.amountMinor), fromMinor(r.labour.amountMinor), fromMinor(r.expenses.amountMinor), fromMinor(r.margin.amountMinor), r.marginPct, b.currency])} />}>
              <AppChart type="bar" ariaLabel="Revenue, labour and expenses by service" format={{ kind: "money", currency: b.currency }} labels={d.profitability.rows.map((r) => r.service)} datasets={[{ label: "Revenue", data: d.profitability.rows.map((r) => r.revenue.amountMinor) }, { label: "Labour", data: d.profitability.rows.map((r) => r.labour.amountMinor) }, { label: "Expenses", data: d.profitability.rows.map((r) => r.expenses.amountMinor) }]} legend />
            </ChartCard>
            <DataTable
              columns={[
                { id: "service", header: "Service", cell: (r) => <span className="font-medium">{r.service}</span> },
                { id: "jobs", header: "Jobs", align: "end", sortable: true, sortValue: (r) => r.jobs, cell: (r) => r.jobs, hideOnMobile: true },
                { id: "rev", header: "Revenue", align: "end", sortable: true, sortValue: (r) => r.revenue.amountMinor, cell: (r) => <MoneyText value={r.revenue} /> },
                { id: "lab", header: "Labour", align: "end", cell: (r) => <MoneyText value={r.labour} />, hideOnMobile: true },
                { id: "exp", header: "Expenses", align: "end", cell: (r) => <MoneyText value={r.expenses} />, hideOnMobile: true },
                { id: "margin", header: "Margin", align: "end", sortable: true, sortValue: (r) => r.marginPct, cell: (r) => <span className="flex flex-col items-end"><MoneyText value={r.margin} /><span className={r.marginPct < 0 ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>{r.marginPct}%</span></span> },
              ]}
              rows={d.profitability.rows}
              getRowId={(r) => r.service}
              sortMode="client"
              caption="Profitability by service"
              empty={<p className="p-4 text-sm text-muted-foreground">No jobs in this range.</p>}
            />
          </section>
        ) : null}
      </div>
      <section id="consolidated" className="space-y-3">
        {d.consolidated ? (
          <>
            <ChartCard title="All locations" description="Consolidated across every location, whatever the location filter." state={d.consolidated.rows.length ? "ready" : "empty"} actions={<Csv name={file("locations")} header={["Location", "Revenue", "Labour", "Expenses", "Margin", "Hours", "Jobs", "Tasks done", "Currency"]} rows={d.consolidated.rows.map((r) => [r.name, fromMinor(r.revenue.amountMinor), fromMinor(r.labour.amountMinor), fromMinor(r.expenses.amountMinor), fromMinor(r.margin.amountMinor), h(r.workedMinutes), r.jobs, r.tasksDone, b.currency])} />}>
              <AppChart type="bar" ariaLabel="Revenue and margin by location" format={{ kind: "money", currency: b.currency }} labels={d.consolidated.rows.map((r) => r.name)} datasets={[{ label: "Revenue", data: d.consolidated.rows.map((r) => r.revenue.amountMinor) }, { label: "Margin", data: d.consolidated.rows.map((r) => r.margin.amountMinor) }]} legend />
            </ChartCard>
            <DataTable
              columns={[
                { id: "name", header: "Location", cell: (r) => <span className="font-medium">{r.name}</span> },
                { id: "rev", header: "Revenue", align: "end", cell: (r) => <MoneyText value={r.revenue} /> },
                { id: "lab", header: "Labour", align: "end", cell: (r) => <MoneyText value={r.labour} />, hideOnMobile: true },
                { id: "exp", header: "Expenses", align: "end", cell: (r) => <MoneyText value={r.expenses} />, hideOnMobile: true },
                { id: "margin", header: "Margin", align: "end", cell: (r) => <MoneyText value={r.margin} /> },
                { id: "hours", header: "Hours", align: "end", cell: (r) => hoursLabel(r.workedMinutes), hideOnMobile: true },
                { id: "jobs", header: "Jobs", align: "end", cell: (r) => r.jobs, hideOnMobile: true },
              ]}
              rows={d.consolidated.rows}
              getRowId={(r) => r.locationId}
              caption="Consolidated by location"
            />
          </>
        ) : (
          <SectionCard title="Consolidated reporting">
            {consolidatedGate}
          </SectionCard>
        )}
      </section>
    </div>
  );
}
