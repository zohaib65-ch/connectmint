"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { DownloadIcon, WrenchIcon } from "lucide-react";
import { DatePicker } from "@/components/forms/fields-advanced";
import { AppChart } from "@/components/shared/charts/AppChart";
import { ChartCard } from "@/components/shared/charts/ChartCard";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatGroup } from "@/components/shared/data/StatGroup";
import { hrefWith } from "@/components/shared/data/url-params";
import { OnlineOnly } from "@/components/shared/gating/OnlineOnly";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import type { CrewRow, MaintenanceReport, ReportRow } from "@/lib/api/domains/maintenance-reports/types";
import { formatInZone, zonedToUtc } from "@/lib/format/date";
import { exportMaintenanceReportAction } from "../report-actions";

/** "2 d 4 h" from hours. */
export const durationText = (h: number | null) => (h === null ? "—" : h < 24 ? `${h} h` : `${Math.floor(h / 24)} d ${h % 24} h`);

function RangeForm({ from, to, error }: { from: string; to: string; error?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [f, setF] = useState(from);
  const [t, setT] = useState(to);
  const [err, setErr] = useState<string | undefined>(error);
  const apply = () => {
    if (!f || !t) return setErr("Choose a start and end date.");
    if (t < f) return setErr("Choose an end date on or after the start date.");
    setErr(undefined);
    router.push(hrefWith(pathname, params, { from: f, to: t }));
  };
  return (
    <div className="flex flex-wrap items-end gap-3">
      <Field className="w-auto">
        <FieldLabel htmlFor="mr-from">From</FieldLabel>
        <DatePicker id="mr-from" value={f} onChange={(v) => setF(v ?? "")} invalid={Boolean(err)} />
      </Field>
      <Field className="w-auto" data-invalid={Boolean(err)}>
        <FieldLabel htmlFor="mr-to">To</FieldLabel>
        <DatePicker id="mr-to" value={t} onChange={(v) => setT(v ?? "")} invalid={Boolean(err)} />
      </Field>
      <Button variant="outline" className="min-h-11" onClick={apply}>
        Show report
      </Button>
      {err ? <FieldError className="w-full">{err}</FieldError> : null}
    </div>
  );
}

/** MNT-07: totals, weekly chart, and tables by category, location and crew, with CSV export. */
export function MaintenanceReports({ campId, base, timeZone, report, from, to, rangeError }: { campId: string; base: string; timeZone: string; report: MaintenanceReport | null; from: string; to: string; rangeError?: string }) {
  const [exporting, setExporting] = useState(false);
  const exportCsv = async () => {
    setExporting(true);
    try {
      const r = await exportMaintenanceReportAction({ campId, from, to });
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
  const consoleHref = (queue: string) => `${base}/maintenance/console?queue=${queue}`;
  const rowCols = (first: string): DataColumn<ReportRow>[] => [
    { id: "label", header: first, cell: (r) => <span className="font-medium">{r.label}</span> },
    { id: "received", header: "Received", align: "end", cell: (r) => <span className="tabular-nums">{r.received}</span> },
    { id: "completed", header: "Completed", align: "end", cell: (r) => <span className="tabular-nums">{r.completed}</span> },
    { id: "median", header: "Median time to complete", align: "end", cell: (r) => <span className="tabular-nums">{durationText(r.medianHours)}</span> },
    { id: "reopened", header: "Reopened", align: "end", cell: (r) => <span className="tabular-nums">{r.reopened}</span> },
  ];
  const crewCols: DataColumn<CrewRow>[] = [
    { id: "label", header: "Crew member", cell: (r) => <span className="font-medium">{r.label}</span> },
    { id: "assigned", header: "Assigned", align: "end", cell: (r) => <span className="tabular-nums">{r.assigned}</span> },
    { id: "completed", header: "Completed", align: "end", cell: (r) => <span className="tabular-nums">{r.completed}</span> },
    { id: "median", header: "Median time to complete", align: "end", cell: (r) => <span className="tabular-nums">{durationText(r.medianHours)}</span> },
    { id: "overdue", header: "Overdue now", align: "end", cell: (r) => <span className="tabular-nums">{r.overdue}</span> },
  ];
  const empty = report && report.totals.received === 0 && report.totals.completed === 0;
  const weekLabel = (d: string) => formatInZone(zonedToUtc(d, "12:00", timeZone), "dayMonth", timeZone);
  return (
    <div className="flex flex-col gap-6">
      <OfflineBanner message="You're offline. Connect to load maintenance reports." />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <RangeForm from={from} to={to} error={rangeError} />
        {report && !empty ? (
          <OnlineOnly reason="You're offline. Connect to export the report.">
            <Button className="min-h-11" onClick={exportCsv} disabled={exporting} aria-busy={exporting}>
              <DownloadIcon aria-hidden />
              Export CSV
            </Button>
          </OnlineOnly>
        ) : null}
      </div>
      {!report ? null : empty ? (
        <EmptyState icon={WrenchIcon} title="Maintenance reports show here" description="No requests were received in this date range. Choose a wider range." />
      ) : (
        <>
          <StatGroup
            label="Report totals"
            stats={[
              { label: "Requests received", value: report.totals.received, href: consoleHref("all") },
              { label: "Completed", value: report.totals.completed, href: consoleHref("completed") },
              { label: "Open now", value: report.totals.openNow, href: consoleHref("open") },
              { label: "Overdue now", value: report.totals.overdueNow, href: consoleHref("overdue") },
              { label: "Median time to complete", value: durationText(report.totals.medianHours), href: consoleHref("completed") },
              { label: "Reopened", value: report.totals.reopened, href: consoleHref("open") },
            ]}
          />
          <ChartCard title="Requests received and completed by week" description="Weeks start on Monday, camp time." height="clamp(240px, 40vw, 320px)">
            <AppChart
              type="bar"
              labels={report.weeks.map((w) => weekLabel(w.weekStart))}
              datasets={[
                { label: "Received", data: report.weeks.map((w) => w.received), colorIndex: 0 },
                { label: "Completed", data: report.weeks.map((w) => w.completed), colorIndex: 1 },
              ]}
              legend
              ariaLabel={`Requests received and completed by week, ${report.weeks.length} weeks`}
              height="100%"
            />
          </ChartCard>
          <SectionCard title="Weekly figures">
            <DataTable
              bare
              caption="Requests received and completed by week"
              columns={[
                { id: "week", header: "Week starting", cell: (w) => weekLabel(w.weekStart) },
                { id: "received", header: "Received", align: "end", cell: (w) => <span className="tabular-nums">{w.received}</span> },
                { id: "completed", header: "Completed", align: "end", cell: (w) => <span className="tabular-nums">{w.completed}</span> },
              ]}
              rows={report.weeks}
              getRowId={(w) => w.weekStart}
            />
          </SectionCard>
          <SectionCard title="By category">
            <DataTable bare caption="By category" columns={rowCols("Category")} rows={report.byCategory} getRowId={(r) => r.key} />
          </SectionCard>
          <SectionCard title="By location">
            <DataTable bare caption="By location" columns={rowCols("Location")} rows={report.byLocation} getRowId={(r) => r.key} />
          </SectionCard>
          <SectionCard title="By crew member">
            <DataTable bare caption="By crew member" columns={crewCols} rows={report.byCrew} getRowId={(r) => r.key} empty={<p className="p-4 text-sm text-muted-foreground">No crew work in this range.</p>} />
          </SectionCard>
        </>
      )}
    </div>
  );
}
