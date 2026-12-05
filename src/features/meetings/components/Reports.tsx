"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { BarChart3Icon, DownloadIcon, WifiOffIcon } from "lucide-react";
import { StatGroup } from "@/components/shared/data/StatGroup";
import { DateText } from "@/components/shared/display/DateText";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { PlanGate } from "@/components/shared/gating/PlanGate";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Button } from "@/components/ui/button";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { CommitteeReport } from "@/lib/api/domains/meetings/types";
import { useOnline } from "@/hooks/use-online";
import { exportReportAction } from "../actions";
import { hoursText } from "./common";

type Ctx = { campId: string; committeeId: string; timeZone: string; base: string; committeeHref: string; features: readonly string[]; isAdmin: boolean };

const chartConfig = {
  attendancePercent: { label: "Attendance (%)", color: "var(--chart-1)" },
  volunteerHours: { label: "Volunteer hours", color: "var(--chart-2)" },
} satisfies ChartConfig;

/** A two-column figure table that becomes label/value rows on phones. */
function Figures({ title, rows }: { title: string; rows: { label: string; value: React.ReactNode }[] }) {
  return (
    <section className="rounded-card border bg-card p-4 shadow-card">
      <h3 className="mb-2 text-base">{title}</h3>
      <dl className="flex flex-col divide-y">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-3 py-2 text-sm">
            <dt className="text-muted-foreground">{r.label}</dt>
            <dd className="tabular">{r.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** COM-11 Committee reports. */
export function Reports({ ctx, report }: { ctx: Ctx; report: CommitteeReport }) {
  const router = useRouter();
  const pathname = usePathname();
  const online = useOnline();
  const [view, setView] = useState<"chart" | "table">("chart");
  const [exporting, startExport] = useTransition();
  const premium = ctx.features.includes("reports.advanced");
  const fy = report.fiscalYear;
  const previous = report.fiscalYears[report.fiscalYears.indexOf(fy) + 1];
  const empty =
    report.meetings.held === 0 && report.projects.completed + report.projects.open === 0 && report.events.items.length === 0 && report.volunteers.verifiedHoursQuarter === 0;

  if (!online)
    return (
      <>
        <OfflineBanner />
        <EmptyState icon={WifiOffIcon} title="Reports need a connection" description="You're offline. Connect to see this committee's report." />
      </>
    );

  const doExport = () =>
    startExport(async () => {
      const res = await exportReportAction(ctx.campId, ctx.committeeId, fy);
      if (!res.ok) {
        toast.add({ title: "Report not exported", description: res.problem.detail, type: "error" });
        return;
      }
      const a = document.createElement("a");
      a.href = res.data.downloadUrl;
      a.download = `committee-report-${fy}.csv`;
      a.click();
      toast.add({ title: "Report exported", type: "success" });
    });

  const exportButton = premium ? (
    <Button variant="outline" className="h-11" onClick={doExport} disabled={exporting} aria-busy={exporting}>
      {exporting ? <Spinner aria-hidden /> : <DownloadIcon aria-hidden />}
      Export CSV
    </Button>
  ) : (
    <Tooltip>
      <TooltipTrigger render={<span tabIndex={0} className="inline-flex" />}>
        <Button variant="outline" className="h-11" disabled>
          <DownloadIcon aria-hidden />
          Export CSV
        </Button>
      </TooltipTrigger>
      <TooltipContent>Exports are part of the Premium plan.</TooltipContent>
    </Tooltip>
  );

  const meetingsHref = `${ctx.committeeHref}/meetings?tab=past`;
  const trends = (report.trends ?? []).map((t) => ({ month: t.month.slice(5), attendancePercent: t.attendancePercent, volunteerHours: t.volunteerHoursQuarter / 4 }));

  return (
    <div className="flex flex-col gap-6">
      <OfflineBanner />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="font-heading text-xl">Reports</h2>
        <div className="flex flex-wrap items-start gap-2">
          <Select
            items={report.fiscalYears.map((y) => ({ value: y, label: `Fiscal year ${y}` }))}
            value={fy}
            onValueChange={(v) => v && router.push(`${pathname}?fiscalYear=${v}`)}
          >
            <SelectTrigger aria-label="Fiscal year" className="h-11 w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {report.fiscalYears.map((y) => (
                <SelectItem key={y} value={y}>
                  Fiscal year {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {exportButton}
        </div>
      </div>

      {empty ? (
        <EmptyState
          icon={BarChart3Icon}
          title="This year's report fills in as the committee meets, runs projects and holds events"
          description={`Nothing has been recorded for ${fy} yet.`}
          action={
            previous ? (
              <ButtonLink href={`${pathname}?fiscalYear=${previous}`} variant="outline">
                View last year
              </ButtonLink>
            ) : undefined
          }
        />
      ) : (
        <>
          <StatGroup
            label={`Fiscal year ${fy} summary`}
            stats={[
              { label: "Members now", value: report.members.now, href: `${ctx.committeeHref}/members` },
              { label: "Meetings held", value: report.meetings.held, href: meetingsHref },
              { label: "Average attendance", value: `${report.meetings.averageAttendancePercent}%`, href: meetingsHref },
              { label: "Projects completed", value: report.projects.completed, href: `${ctx.committeeHref}/projects?status=completed` },
              { label: "Events held", value: report.events.held, href: `${ctx.base}/events?committeeId=${ctx.committeeId}` },
              { label: "Verified volunteer hours", value: hoursText(report.volunteers.verifiedHoursQuarter), href: `${ctx.committeeHref}/volunteers?view=volunteers&fy=${fy}` },
            ]}
          />
          <div className="grid gap-4 lg:grid-cols-2">
            <Figures
              title="Membership"
              rows={[
                { label: "Joined", value: report.members.joined },
                { label: "Left", value: report.members.left },
                { label: "Removed", value: report.members.removed },
              ]}
            />
            <section className="rounded-card border bg-card p-4 shadow-card">
              <h3 className="mb-2 text-base">Projects</h3>
              {report.projects.byPriority.length === 0 ? (
                <p className="text-sm text-muted-foreground">No projects this year.</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Priority</TableHead>
                        <TableHead className="text-right">Completed</TableHead>
                        <TableHead className="text-right">Open</TableHead>
                        <TableHead className="text-right">Overdue</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {report.projects.byPriority.map((p) => (
                        <TableRow key={p.priority}>
                          <TableCell className="capitalize">{p.priority}</TableCell>
                          <TableCell className="text-right tabular">{p.completed}</TableCell>
                          <TableCell className="text-right tabular">{p.open}</TableCell>
                          <TableCell className="text-right tabular">{p.overdue}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </section>
            <section className="rounded-card border bg-card p-4 shadow-card">
              <h3 className="mb-2 text-base">Events</h3>
              {report.events.items.length === 0 ? (
                <p className="text-sm text-muted-foreground">No events this year.</p>
              ) : (
                <ul className="flex flex-col divide-y">
                  {report.events.items.map((e) => (
                    <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                      <span className="flex flex-col">
                        <Link href={`${ctx.base}/events/${e.id}`} className="font-medium text-primary underline-offset-4 hover:underline">
                          {e.title}
                        </Link>
                        <DateText value={e.date} format="date" timeZone="UTC" className="text-muted-foreground" />
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="tabular">{e.attendees} attendees</span>
                        <StatusBadge status={e.status} size="sm" />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="rounded-card border bg-card p-4 shadow-card">
              <h3 className="mb-2 text-base">Budget</h3>
              <PlanGate feature="finance" featureName="Committee budgets" features={ctx.features} isAdmin={ctx.isAdmin} billingHref={`${ctx.base}/admin`}>
                {report.budget ? (
                  <>
                    <dl className="flex flex-col divide-y text-sm">
                      {(
                        [
                          ["Allocated", report.budget.allocated],
                          ["Committed", report.budget.committed],
                          ["Spent", report.budget.actual],
                          ["Available", report.budget.available],
                        ] as const
                      ).map(([label, value]) => (
                        <div key={label} className="flex justify-between gap-3 py-2">
                          <dt className="text-muted-foreground">{label}</dt>
                          <dd>
                            <MoneyText value={value} emphasis={label === "Available"} />
                          </dd>
                        </div>
                      ))}
                    </dl>
                    <Link href={`${ctx.base}/finance`} className="mt-2 inline-block text-sm text-primary underline-offset-4 hover:underline">
                      Open closeout reconciliation in Finance
                    </Link>
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">No budget was allocated to this committee for {fy}.</p>
                )}
              </PlanGate>
            </section>
          </div>
          <section className="rounded-card border bg-card p-4 shadow-card">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base">How have attendance and volunteer hours changed month by month?</h3>
              {premium ? (
                <ToggleGroup variant="outline" aria-label="Trend view" value={[view]} onValueChange={(v: string[]) => v[0] && setView(v[0] as "chart" | "table")}>
                  <ToggleGroupItem value="chart" className="min-h-11">Chart</ToggleGroupItem>
                  <ToggleGroupItem value="table" className="min-h-11">Data table</ToggleGroupItem>
                </ToggleGroup>
              ) : null}
            </div>
            <PlanGate feature="reports.advanced" featureName="Report trends" features={ctx.features} isAdmin={ctx.isAdmin} billingHref={`${ctx.base}/admin`}>
              {view === "chart" ? (
                <ChartContainer config={chartConfig} className="aspect-auto h-60 w-full lg:h-80">
                  <LineChart data={trends} margin={{ left: 4, right: 12 }}>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="month" tickLine={false} axisLine={false} />
                    <YAxis tickLine={false} axisLine={false} width={32} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Line dataKey="attendancePercent" stroke="var(--color-attendancePercent)" strokeWidth={2} dot={false} />
                    <Line dataKey="volunteerHours" stroke="var(--color-volunteerHours)" strokeWidth={2} dot={false} />
                  </LineChart>
                </ChartContainer>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Month</TableHead>
                        <TableHead className="text-right">Attendance (%)</TableHead>
                        <TableHead className="text-right">Volunteer hours</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {trends.map((t) => (
                        <TableRow key={t.month}>
                          <TableCell className="tabular">
                            {fy}-{t.month}
                          </TableCell>
                          <TableCell className="text-right tabular">{t.attendancePercent}</TableCell>
                          <TableCell className="text-right tabular">{t.volunteerHours}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </PlanGate>
          </section>
        </>
      )}
    </div>
  );
}
