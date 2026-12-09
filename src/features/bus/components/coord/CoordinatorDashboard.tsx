"use client";

// BUS-09 Coordinator dashboard: totals by child, household, school, grade, route, weekday and AM/PM; occupancy
// against capacity (Chart.js, with the same figures as a table); gaps; volunteer availability; demand by bus, grade,
// day and direction; today's runs; alerts; and a link to targeted notices with a recipient count. Every figure comes
// from the server.

import { AlertTriangleIcon, BusIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AppChart } from "@/components/shared/charts/AppChart";
import { ChartCard } from "@/components/shared/charts/ChartCard";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatGroup } from "@/components/shared/data/StatGroup";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useOnline } from "@/hooks/use-online";
import type { CoordinatorDashboard as Data, CountRow, Weekday } from "@/lib/api/domains/bus/types";
import { WEEKDAYS } from "@/lib/api/domains/bus/types";
import { formatInZone, localDateInZone } from "@/lib/format/date";
import { directionLabel, discrepancyLabel, liveTypeLabel, liveTypeStatus, weekdayShort } from "../../labels";
import { PlainSelect } from "../BusClient";

type Ctx = { campId: string; busBase: string; timeZone: string };
type Today = Data["today"][number];
type Occ = Data["occupancy"][number];
type Avail = Data["volunteerAvailability"][number];

const countCols = (first: string): DataColumn<CountRow>[] => [
  { id: "label", header: first, cell: (r) => r.label, sortable: true, sortValue: (r) => r.label },
  { id: "children", header: "Children", align: "end", cell: (r) => <span className="tabular-nums">{r.children}</span>, sortable: true, sortValue: (r) => r.children },
  { id: "households", header: "Households", align: "end", cell: (r) => <span className="tabular-nums">{r.households}</span>, sortable: true, sortValue: (r) => r.households },
];

export function CoordinatorDashboard({ ctx, data, filters }: { ctx: Ctx; data: Data; filters: { termId?: string; grade?: string } }) {
  const online = useOnline();
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [view, setView] = useState<"chart" | "table">("chart");
  const [totals, setTotals] = useState<"bySchool" | "byGrade" | "byRoute" | "byWeekday" | "byDirection" | "byHousehold">("byGrade");
  const set = (k: string, v?: string) => {
    const q = new URLSearchParams(sp.toString());
    if (v) q.set(k, v);
    else q.delete(k);
    router.push(`${pathname}?${q.toString()}`);
  };
  const today = localDateInZone(new Date(), ctx.timeZone);
  const coord = `${ctx.busBase}/coordinator`;
  const s = data.stats;
  const busNames = [...new Set(data.demand.map((d) => d.busName))];

  if (!data.term) {
    return <EmptyState icon={BusIcon} title="No bus term yet" description="Create a term to plan buses, rules and the roster." action={<ButtonLink href={`${coord}/term`} className="min-h-11">Set up a term</ButtonLink>} />;
  }

  const todayCols: DataColumn<Today>[] = [
    { id: "bus", header: "Run", cell: (t) => `${t.busName} ${directionLabel(t.direction)}` },
    { id: "status", header: "Live status", cell: (t) => (t.status ? <StatusBadge status={liveTypeStatus[t.status]} label={liveTypeLabel[t.status]} size="sm" /> : <span className="text-muted-foreground">No update</span>) },
    { id: "riders", header: "Boarded", align: "end", cell: (t) => <span className="tabular-nums">{t.boarded} of {t.expected}</span> },
    { id: "staff", header: "Volunteers", align: "end", cell: (t) => <span className={`tabular-nums ${t.staffing.filled < t.staffing.required ? "text-destructive" : ""}`}>{t.staffing.filled} of {t.staffing.required}</span> },
    {
      id: "open",
      header: <span className="sr-only">Open</span>,
      cell: (t) => (
        <div className="flex justify-end gap-1">
          <ButtonLink href={`${ctx.busBase}/manifest/${t.busId}/${today}/${t.direction}`} size="sm" variant="ghost" className="min-h-11">Manifest</ButtonLink>
          <ButtonLink href={`${ctx.busBase}/live/${t.busId}?direction=${t.direction}`} size="sm" variant="ghost" className="min-h-11">Live</ButtonLink>
        </div>
      ),
    },
  ];
  const occCols: DataColumn<Occ>[] = [
    { id: "bus", header: "Bus", cell: (o) => o.busName },
    { id: "cap", header: "Seats", align: "end", cell: (o) => <span className="tabular-nums">{o.capacity}</span> },
    { id: "peak", header: "Busiest run", align: "end", cell: (o) => <span className={`tabular-nums ${o.peak > o.capacity ? "text-destructive" : ""}`}>{o.peak}</span> },
    { id: "avg", header: "Average", align: "end", cell: (o) => <span className="tabular-nums">{o.average}</span> },
  ];
  const availCols: DataColumn<Avail>[] = [
    { id: "day", header: "Day", cell: (a) => a.label },
    { id: "free", header: "Volunteers free", align: "end", cell: (a) => <span className="tabular-nums">{a.available}</span> },
    { id: "need", header: "Places to fill", align: "end", cell: (a) => <span className={`tabular-nums ${a.needed > a.available ? "text-destructive" : ""}`}>{a.needed}</span> },
  ];
  type DemandRow = { busName: string; cells: Record<string, { riders: number; capacity: number }> };
  const demandRows: DemandRow[] = busNames.map((b) => ({ busName: b, cells: Object.fromEntries(data.demand.filter((d) => d.busName === b).map((d) => [`${d.weekday}_${d.direction}`, { riders: d.riders, capacity: d.capacity }])) }));
  const demandCols: DataColumn<DemandRow>[] = [
    { id: "bus", header: "Bus", cell: (r) => r.busName },
    ...WEEKDAYS.flatMap((wd: Weekday) =>
      (["am", "pm"] as const).map(
        (d): DataColumn<DemandRow> => ({
          id: `${wd}_${d}`,
          header: `${weekdayShort[wd]} ${directionLabel(d)}`,
          align: "end",
          cell: (r) => {
            const c = r.cells[`${wd}_${d}`];
            return c ? <span className={`tabular-nums ${c.riders > c.capacity ? "font-semibold text-destructive" : ""}`}>{c.riders}/{c.capacity}</span> : "–";
          },
        }),
      ),
    ),
  ];

  return (
    <div className="grid gap-6">
      {!online ? <OfflineBanner message="You're offline. Figures shown are from when the page loaded." /> : null}
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-56">
          <PlainSelect id="d-term" label="Term" value={data.term.id} onChange={(v) => set("termId", v)} options={data.terms.map((t) => ({ value: t.id, label: `${t.name}${t.status !== "published" ? ` (${t.status})` : ""}` }))} />
        </div>
        <div className="w-44">
          <PlainSelect id="d-grade" label="Grade" value={filters.grade ?? "all"} onChange={(v) => set("grade", v === "all" ? undefined : v)} options={[{ value: "all", label: "All grades" }, ...data.grades.map((g) => ({ value: g, label: g }))]} />
        </div>
        <ButtonLink href={`${coord}/notices`} variant="outline" className="min-h-11">
          Send a targeted notice
        </ButtonLink>
      </div>

      <StatGroup
        label="Programme"
        stats={[
          { label: "Children riding", value: s.children, href: `${coord}?view=totals` },
          { label: "Households", value: s.households, href: `${coord}?view=totals` },
          { label: "Volunteers", value: s.volunteersAvailable, href: `${coord}/roster` },
          { label: "Waiting for approval", value: s.pendingApprovals, href: `${coord}/approvals` },
          { label: "Open discrepancies", value: s.openDiscrepancies, href: `${coord}#alerts` },
          { label: "Short-staffed shifts", value: s.understaffed, href: `${coord}/roster?staffing=under`, hint: "Next 14 days" },
        ]}
      />

      <SectionCard title="Today">
        <DataTable columns={todayCols} rows={data.today} getRowId={(t) => `${t.busId}_${t.direction}`} mobileRow={(t) => (
          <div className="grid gap-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">{t.busName} {directionLabel(t.direction)}</span>
              {t.status ? <StatusBadge status={liveTypeStatus[t.status]} label={liveTypeLabel[t.status]} size="sm" /> : null}
            </div>
            <span className="text-sm text-muted-foreground">Boarded {t.boarded} of {t.expected} · volunteers {t.staffing.filled} of {t.staffing.required}</span>
            <ButtonLink href={`${ctx.busBase}/manifest/${t.busId}/${today}/${t.direction}`} size="sm" variant="outline" className="min-h-11 justify-self-start">Manifest</ButtonLink>
          </div>
        )} empty={<p className="text-sm text-muted-foreground">No runs today.</p>} bare />
      </SectionCard>

      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard
          title="Occupancy against capacity"
          description="Busiest run and average riders per bus this term."
          state={data.occupancy.length ? "ready" : "empty"}
          actions={
            <ToggleGroup variant="outline" aria-label="Occupancy view" value={[view]} onValueChange={(v: string[]) => v[0] && setView(v[0] as "chart" | "table")}>
              <ToggleGroupItem value="chart" className="min-h-11">Chart</ToggleGroupItem>
              <ToggleGroupItem value="table" className="min-h-11">Data table</ToggleGroupItem>
            </ToggleGroup>
          }
        >
          {view === "chart" ? (
            <AppChart
              type="bar"
              labels={data.occupancy.map((o) => o.busName)}
              datasets={[
                { label: "Seats", data: data.occupancy.map((o) => o.capacity), colorIndex: 0 },
                { label: "Busiest run", data: data.occupancy.map((o) => o.peak), colorIndex: 1 },
                { label: "Average", data: data.occupancy.map((o) => o.average), colorIndex: 2 },
              ]}
              ariaLabel="Seats, busiest run and average riders per bus. Switch to Data table for the figures."
            />
          ) : (
            <DataTable columns={occCols} rows={data.occupancy} getRowId={(o) => o.busName} mobile="table" bare />
          )}
        </ChartCard>

        <SectionCard title="Gaps">
          {data.gaps.length ? (
            <ul className="divide-y">
              {data.gaps.map((g, i) => (
                <li key={`${g.label}-${i}`} className="flex items-center justify-between gap-3 py-2">
                  <span>
                    <span className="font-medium">{g.label}</span> <span className="text-sm text-muted-foreground">· {g.detail}</span>
                  </span>
                  <StatusBadge status={g.kind === "capacity" ? "over_capacity" : "open"} label={g.kind === "capacity" ? "Capacity" : "Staffing"} size="sm" />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No capacity or staffing gaps in the next two weeks.</p>
          )}
          {data.busRequirements.length ? (
            <div className="mt-4">
              <h3 className="mb-1 text-sm font-semibold">Supervision</h3>
              <ul className="list-disc ps-5 text-sm">{data.busRequirements.map((r) => <li key={r}>{r}</li>)}</ul>
            </div>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-2">
            <ButtonLink href={`${coord}/roster?staffing=under`} variant="outline" size="sm" className="min-h-11">Fill shifts</ButtonLink>
            <ButtonLink href={`${coord}/routes`} variant="outline" size="sm" className="min-h-11">Capacity and buses</ButtonLink>
          </div>
        </SectionCard>
      </div>

      <SectionCard title={`Demand by bus, day and direction${filters.grade ? ` (${filters.grade})` : ""}`}>
        <DataTable columns={demandCols} rows={demandRows} getRowId={(r) => r.busName} mobile="table" bare empty={<p className="text-sm text-muted-foreground">No riders match.</p>} />
      </SectionCard>

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard
          title="Totals"
          action={
            <div className="w-48">
              <PlainSelect
                id="t-by"
                label="Group by"
                hideLabel
                value={totals}
                onChange={(v) => setTotals(v as typeof totals)}
                options={[
                  { value: "byGrade", label: "By grade" },
                  { value: "bySchool", label: "By school" },
                  { value: "byRoute", label: "By route" },
                  { value: "byWeekday", label: "By weekday" },
                  { value: "byDirection", label: "By AM / PM" },
                  { value: "byHousehold", label: "By household" },
                ]}
              />
            </div>
          }
        >
          {totals === "byHousehold" ? (
            <DataTable
              columns={[
                { id: "label", header: "Household", cell: (r: { label: string; children: number }) => r.label, sortable: true, sortValue: (r) => r.label },
                { id: "children", header: "Children", align: "end", cell: (r) => <span className="tabular-nums">{r.children}</span>, sortable: true, sortValue: (r) => r.children },
              ]}
              rows={data.totals.byHousehold}
              getRowId={(r) => r.label}
              sortMode="client"
              mobile="table"
              bare
              pageSize={10}
            />
          ) : (
            <DataTable columns={countCols({ bySchool: "School", byGrade: "Grade", byRoute: "Route", byWeekday: "Weekday", byDirection: "Direction" }[totals])} rows={data.totals[totals]} getRowId={(r) => r.label} sortMode="client" mobile="table" bare />
          )}
        </SectionCard>
        <SectionCard title="Volunteer availability, next 7 days">
          <DataTable columns={availCols} rows={data.volunteerAvailability} getRowId={(a) => a.label} mobile="table" bare />
        </SectionCard>
      </div>

      <section id="alerts" aria-labelledby="alerts-h">
        <SectionCard title="Alerts">
          {data.discrepancies.length ? (
            <ul className="grid gap-3">
              {data.discrepancies.map((d) => (
                <li key={d.id} className="flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-sm">
                    <p className="font-medium">
                      <AlertTriangleIcon className="me-1 inline size-4 text-attention" aria-hidden />
                      {discrepancyLabel[d.type]} · {d.busName} {directionLabel(d.direction)}
                    </p>
                    <p>{d.note}</p>
                    <p className="text-muted-foreground">
                      {d.reporter} · {formatInZone(d.at, "datetime", ctx.timeZone)}
                    </p>
                  </div>
                  <ButtonLink href={`${ctx.busBase}/manifest/${d.busId}/${d.date}/${d.direction}`} variant="outline" size="sm" className="min-h-11">
                    Review on the manifest
                  </ButtonLink>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No open discrepancies.</p>
          )}
        </SectionCard>
      </section>
    </div>
  );
}
