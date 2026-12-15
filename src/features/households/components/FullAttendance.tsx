"use client";

// M3 Batch 2 attendance for a standalone household, beside the shared check-in log and leave approvals: timesheets
// (daily and weekly), an attendance report (Chart.js, DataTable, CSV export) and leave balances, where the household
// can record leave for staff who don't use the app. Recorded leave waits in Leave requests for approval; approved
// leave moves the staff member's tasks by each task's leave rule.

import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarPlusIcon, ChevronLeftIcon, ChevronRightIcon, ClockIcon, DownloadIcon, PlaneIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { SelectField, TextareaField } from "@/components/forms/fields";
import { DateField } from "@/components/forms/fields-advanced";
import { PersonField } from "@/components/forms/fields-choice";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { AppChart } from "@/components/shared/charts/AppChart";
import { ChartCard } from "@/components/shared/charts/ChartCard";
import { DataTable } from "@/components/shared/data/DataTable";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useOnline } from "@/hooks/use-online";
import type { HcPerson, LeaveBalance, LeaveRequest, Timesheet, TimesheetRow } from "@/lib/api/domains/home-connect/types";
import { recordLeaveAction } from "@/features/home-connect/actions";
import { newKey, PlainSelect, useHcAction } from "@/features/home-connect/components/HcClient";
import { addDays, attendanceBadge, fmtDate, fmtRange, leaveTypeLabel, partOfDayLabel } from "@/features/home-connect/labels";
import { downloadCsv } from "../csv";

type Ctx = { campId: string; timeZone: string; manager: boolean; today: string };

const hours = (min: number) => (min / 60).toLocaleString("en-GB", { maximumFractionDigits: 1 });
const timeOf = (iso: string | undefined, tz: string) => (iso ? new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: tz }).format(new Date(iso)) : "—");


// ---- Timesheets -------------------------------------------------------------------------------------------------

export function TimesheetsTab({ ctx, sheet, people, view, staffId }: { ctx: Ctx; sheet: Timesheet; people: HcPerson[]; view: "weekly" | "daily"; staffId?: string }) {
  const path = usePathname();
  const router = useRouter();
  const staff = people.filter((p) => p.kind === "staff" && p.status !== "invited");
  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams({ tab: "timesheets" });
    const next = { from: sheet.from, view, staff: staffId, ...patch };
    for (const [k, v] of Object.entries(next)) if (v) p.set(k, v);
    return `${path}?${p.toString()}`;
  };
  const days = Array.from({ length: 7 }, (_, i) => addDays(sheet.from, i));
  const dayRows = sheet.rows.flatMap((r) => r.days.map((d) => ({ ...d, staff: r.staff, id: `${r.staff.id}~${d.date}` }))).sort((a, b) => b.date.localeCompare(a.date) || a.staff.name.localeCompare(b.staff.name));
  const exportIt = () =>
    view === "weekly"
      ? downloadCsv(
          `timesheet-${sheet.from}.csv`,
          ["Staff", ...days.map((d) => d), "Worked hours", "Scheduled hours", "Late days", "Missed days", "Leave days"],
          sheet.rows.map((r) => [r.staff.name, ...days.map((d) => hours(r.days.find((x) => x.date === d)?.workedMinutes ?? 0)), hours(r.workedMinutes), hours(r.scheduledMinutes), r.lateDays, r.absentDays, r.leaveDays]),
        )
      : downloadCsv(
          `timesheet-daily-${sheet.from}.csv`,
          ["Date", "Staff", "Check-in", "Check-out", "Worked hours", "Scheduled hours", "Status", "Late"],
          dayRows.map((d) => [d.date, d.staff.name, timeOf(d.checkInAt, ctx.timeZone), timeOf(d.checkOutAt, ctx.timeZone), hours(d.workedMinutes), hours(d.scheduledMinutes), attendanceBadge[d.status].label, d.late ? "Yes" : "No"]),
        );
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-2">
          <ButtonLink href={qs({ from: addDays(sheet.from, -7) })} variant="outline" size="icon" className="size-11" aria-label="Previous week">
            <ChevronLeftIcon aria-hidden />
          </ButtonLink>
          <p className="font-medium">{fmtRange(sheet.from, sheet.to)}</p>
          <ButtonLink href={qs({ from: addDays(sheet.from, 7) })} variant="outline" size="icon" className="size-11" aria-label="Next week" aria-disabled={sheet.to >= ctx.today || undefined}>
            <ChevronRightIcon aria-hidden />
          </ButtonLink>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-52">
            <PlainSelect id="ts-staff" label="Staff member" value={staffId ?? "all"} onChange={(v) => router.push(qs({ staff: v === "all" ? undefined : v }))} options={[{ value: "all", label: "Everyone" }, ...staff.map((p) => ({ value: p.id, label: p.name }))]} />
          </div>
          <Button variant="outline" className="min-h-11" onClick={exportIt} disabled={!sheet.rows.length}>
            <DownloadIcon aria-hidden /> Export CSV
          </Button>
        </div>
      </div>
      <NavTabs
        label="Timesheet view"
        active={view}
        scroll
        tabs={[
          { id: "weekly", label: "Weekly", href: qs({ view: "weekly" }) },
          { id: "daily", label: "Daily", href: qs({ view: "daily" }) },
        ]}
      />
      {view === "weekly" ? (
        <DataTable
          rows={sheet.rows}
          getRowId={(r) => r.staff.id}
          empty={<EmptyState icon={ClockIcon} title="No hours this week" description="Scheduled days and check-ins show here once staff start work." className="border-0" />}
          mobileRow={(r) => (
            <div className="grid gap-1">
              <p className="font-medium">{r.staff.name}</p>
              <p className="text-sm text-muted-foreground">
                {hours(r.workedMinutes)} of {hours(r.scheduledMinutes)} hours · {r.lateDays} late · {r.absentDays} missed · {r.leaveDays} on leave
              </p>
            </div>
          )}
          columns={[
            { id: "name", header: "Staff", cell: (r) => <span className="font-medium">{r.staff.name}</span> },
            ...days.map((d) => ({
              id: d,
              header: fmtDate(d, "weekday").split(" ")[0]!,
              align: "end" as const,
              cell: (r: TimesheetRow) => {
                const x = r.days.find((y) => y.date === d);
                if (!x) return <span className="text-muted-foreground">–</span>;
                if (x.status === "on_leave") return <span className="text-muted-foreground">Leave</span>;
                return <span className={x.late ? "tabular font-medium underline decoration-dotted underline-offset-4" : "tabular"}>{x.late ? <span className="sr-only">Checked in late: </span> : null}{x.workedMinutes ? hours(x.workedMinutes) : x.status === "not_checked_in" && d < ctx.today ? "Missed" : "0"}</span>;
              },
            })),
            { id: "total", header: "Worked", align: "end", cell: (r) => <span className="tabular font-medium">{hours(r.workedMinutes)} h</span> },
            { id: "sched", header: "Scheduled", align: "end", cell: (r) => <span className="tabular">{hours(r.scheduledMinutes)} h</span> },
          ]}
        />
      ) : (
        <DataTable
          rows={dayRows}
          getRowId={(r) => r.id}
          empty={<EmptyState icon={ClockIcon} title="No days to show" description="Scheduled days and check-ins show here." className="border-0" />}
          columns={[
            { id: "date", header: "Day", cell: (r) => fmtDate(r.date, "weekday") },
            { id: "staff", header: "Staff", cell: (r) => r.staff.name },
            { id: "in", header: "In", cell: (r) => <span className="tabular">{timeOf(r.checkInAt, ctx.timeZone)}</span> },
            { id: "out", header: "Out", cell: (r) => <span className="tabular">{timeOf(r.checkOutAt, ctx.timeZone)}</span> },
            { id: "worked", header: "Worked", align: "end", cell: (r) => <span className="tabular">{hours(r.workedMinutes)} h</span> },
            {
              id: "status",
              header: "Status",
              cell: (r) => (
                <span className="flex flex-wrap gap-1">
                  <StatusBadge status={attendanceBadge[r.status].status} label={attendanceBadge[r.status].label} size="sm" />
                  {r.late ? <StatusBadge status="pending" label="Late" size="sm" /> : null}
                </span>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}

// ---- Report -----------------------------------------------------------------------------------------------------

export function AttendanceReportTab({ sheet, weeks }: { ctx: Ctx; sheet: Timesheet; weeks: number }) {
  const online = useOnline();
  const path = usePathname();
  const rows = sheet.rows;
  const worked = rows.reduce((n, r) => n + r.workedMinutes, 0);
  const scheduled = rows.reduce((n, r) => n + r.scheduledMinutes, 0);
  const days = rows.reduce((n, r) => n + r.days.filter((d) => d.checkInAt).length, 0);
  const late = rows.reduce((n, r) => n + r.lateDays, 0);
  const onTime = days ? Math.round(((days - late) / days) * 100) : 0;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <NavTabs
          label="Report period"
          active={String(weeks)}
          scroll
          tabs={[
            { id: "1", label: "This week", href: `${path}?tab=reports&weeks=1` },
            { id: "4", label: "4 weeks", href: `${path}?tab=reports&weeks=4` },
            { id: "8", label: "8 weeks", href: `${path}?tab=reports&weeks=8` },
          ]}
        />
        <Button
          variant="outline"
          className="min-h-11"
          disabled={!rows.length}
          onClick={() =>
            downloadCsv(
              `attendance-${sheet.from}-to-${sheet.to}.csv`,
              ["Staff", "Worked hours", "Scheduled hours", "Days worked", "Late days", "Missed days", "Leave days"],
              rows.map((r) => [r.staff.name, hours(r.workedMinutes), hours(r.scheduledMinutes), r.days.filter((d) => d.checkInAt).length, r.lateDays, r.absentDays, r.leaveDays]),
            )
          }
        >
          <DownloadIcon aria-hidden /> Export CSV
        </Button>
      </div>
      <dl className="grid gap-3 sm:grid-cols-3">
        {[
          { label: "Hours worked", value: `${hours(worked)} h` },
          { label: "Of scheduled hours", value: scheduled ? `${Math.round((worked / scheduled) * 100)}%` : "–" },
          { label: "On time", value: days ? `${onTime}%` : "–" },
        ].map((x) => (
          <div key={x.label} className="rounded-card border bg-card p-4">
            <dt className="text-sm text-muted-foreground">{x.label}</dt>
            <dd className="mt-1 text-xl font-semibold tabular">{x.value}</dd>
          </div>
        ))}
      </dl>
      <ChartCard
        title="Hours by staff member"
        description={fmtRange(sheet.from, sheet.to)}
        state={!online ? "offline" : rows.length ? "ready" : "empty"}
        copy={{ empty: { title: "No hours in this period", description: "Check-ins show here once staff start work." } }}
      >
        <AppChart
          type="bar"
          labels={rows.map((r) => r.staff.name)}
          datasets={[
            { label: "Scheduled", data: rows.map((r) => Math.round((r.scheduledMinutes / 60) * 10) / 10), colorIndex: 1 },
            { label: "Worked", data: rows.map((r) => Math.round((r.workedMinutes / 60) * 10) / 10), colorIndex: 0 },
          ]}
          format={{ kind: "hours" }}
          legend
          ariaLabel={`Hours scheduled and worked by each staff member from ${sheet.from} to ${sheet.to}. The table below has the same figures.`}
        />
      </ChartCard>
      <DataTable
        rows={rows}
        getRowId={(r) => r.staff.id}
        empty={<EmptyState icon={ClockIcon} title="No attendance in this period" description="Scheduled days and check-ins show here." className="border-0" />}
        columns={[
          { id: "name", header: "Staff", cell: (r) => <span className="font-medium">{r.staff.name}</span> },
          { id: "worked", header: "Worked", align: "end", cell: (r) => <span className="tabular">{hours(r.workedMinutes)} h</span> },
          { id: "sched", header: "Scheduled", align: "end", cell: (r) => <span className="tabular">{hours(r.scheduledMinutes)} h</span>, hideOnMobile: true },
          { id: "late", header: "Late", align: "end", cell: (r) => <span className="tabular">{r.lateDays}</span> },
          { id: "missed", header: "Missed", align: "end", cell: (r) => <span className={r.absentDays ? "tabular font-medium text-destructive" : "tabular"}>{r.absentDays}</span> },
          { id: "leave", header: "Leave days", align: "end", cell: (r) => <span className="tabular">{r.leaveDays}</span>, hideOnMobile: true },
        ]}
      />
    </div>
  );
}

// ---- Leave balances ---------------------------------------------------------------------------------------------

export function LeaveBalancesTab({ ctx, year, balances, pending, people }: { ctx: Ctx; year: number; balances: LeaveBalance[]; pending: LeaveRequest[]; people: HcPerson[] }) {
  const online = useOnline();
  const path = usePathname();
  const [recording, setRecording] = useState(false);
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <NavTabs
          label="Year"
          active={String(year)}
          scroll
          tabs={[year - 1, Number(ctx.today.slice(0, 4))].filter((y, i, a) => a.indexOf(y) === i).map((y) => ({ id: String(y), label: String(y), href: `${path}?tab=balances&year=${y}` }))}
        />
        {ctx.manager ? (
          <Button className="min-h-11" disabled={!online} onClick={() => setRecording(true)}>
            <CalendarPlusIcon aria-hidden /> Record leave
          </Button>
        ) : null}
      </div>
      {pending.length ? (
        <Alert>
          <AlertDescription className="text-foreground">
            {pending.length === 1 ? "1 leave request is" : `${pending.length} leave requests are`} waiting for a decision.{" "}
            <Link href={`${path}?tab=leave`} className="font-medium text-primary underline underline-offset-4">
              Review leave requests
            </Link>
          </AlertDescription>
        </Alert>
      ) : null}
      <DataTable
        rows={balances}
        getRowId={(b) => b.staff.id}
        empty={<EmptyState icon={PlaneIcon} title="No staff to show" description="Leave balances show for staff who have started work." className="border-0" />}
        mobileRow={(b) => (
          <div className="grid gap-1">
            <p className="font-medium">{b.staff.name}</p>
            <p className="text-sm text-muted-foreground">
              Annual: {b.annual.remaining} of {b.annual.allowance + b.annual.carriedOver} days left{b.annual.pending ? ` (${b.annual.pending} pending)` : ""} · Sick: {b.sick.taken} taken
            </p>
          </div>
        )}
        columns={[
          { id: "name", header: "Staff", cell: (b) => <span className="font-medium">{b.staff.name}</span> },
          { id: "allow", header: "Annual allowance", align: "end", cell: (b) => <span className="tabular">{b.annual.allowance + b.annual.carriedOver}{b.annual.carriedOver ? ` (incl. ${b.annual.carriedOver} carried)` : ""}</span> },
          { id: "taken", header: "Taken", align: "end", cell: (b) => <span className="tabular">{b.annual.taken}</span> },
          { id: "pending", header: "Pending", align: "end", cell: (b) => <span className="tabular">{b.annual.pending}</span> },
          { id: "left", header: "Left", align: "end", cell: (b) => <span className={b.annual.remaining < 0 ? "tabular font-semibold text-destructive" : "tabular font-semibold"}>{b.annual.remaining}</span> },
          { id: "sick", header: "Sick taken", align: "end", cell: (b) => <span className="tabular">{b.sick.taken} of {b.sick.allowance}</span>, hideOnMobile: true },
          { id: "unpaid", header: "Unpaid", align: "end", cell: (b) => <span className="tabular">{b.unpaidTaken}</span>, hideOnMobile: true },
        ]}
      />
      <p className="text-sm text-muted-foreground">Days count working days only. Half days count as 0.5.</p>
      {recording ? <RecordLeaveDialog ctx={ctx} people={people} onClose={() => setRecording(false)} /> : null}
    </div>
  );
}

const leaveSchema = z
  .object({
    staffId: z.string().min(1, "Choose a staff member."),
    type: z.enum(["annual", "sick", "unpaid", "other"]),
    startDate: z.string().min(1, "Choose the first day."),
    endDate: z.string().min(1, "Choose the last day."),
    partOfDay: z.enum(["full", "morning", "afternoon"]),
    reason: z.string().max(300, "Keep the reason under 300 characters."),
  })
  .superRefine((v, c) => {
    if (v.endDate && v.startDate && v.endDate < v.startDate) c.addIssue({ code: "custom", path: ["endDate"], message: "The last day can't be before the first." });
    if (v.partOfDay !== "full" && v.startDate !== v.endDate) c.addIssue({ code: "custom", path: ["partOfDay"], message: "Half days are for a single day." });
  });

function RecordLeaveDialog({ ctx, people, onClose }: { ctx: Ctx; people: HcPerson[]; onClose: () => void }) {
  const { exec, busy } = useHcAction();
  const [key] = useState(newKey);
  const staff = people.filter((p) => p.kind === "staff" && p.status === "active").map((p) => ({ id: p.id, name: p.name }));
  const form = useForm<z.infer<typeof leaveSchema>>({ resolver: zodResolver(leaveSchema), defaultValues: { staffId: "", type: "annual", startDate: ctx.today, endDate: ctx.today, partOfDay: "full", reason: "" } });
  const save = form.handleSubmit(async (v) => {
    const r = await exec("leave", () => recordLeaveAction({ campId: ctx.campId, key, leave: { ...v, reason: v.reason || undefined } }), {
      success: "Leave recorded. Approve it in Leave requests.",
      onProblem: (p) => {
        for (const e of p.errors ?? []) {
          const f = e.field.replace(/^leave\./, "") as keyof z.infer<typeof leaveSchema>;
          if (["staffId", "type", "startDate", "endDate", "partOfDay", "reason"].includes(f)) form.setError(f, { message: e.message });
        }
        return Boolean(p.errors?.length);
      },
    });
    if (r.ok) onClose();
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Record leave"
      description="For staff who don’t use the app. It waits in Leave requests until someone approves it."
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton form="hh-leave" pending={busy === "leave"} className="min-h-11">
            Record leave
          </SubmitButton>
        </>
      }
    >
      <form id="hh-leave" noValidate onSubmit={save} className="grid gap-4 py-2">
        <PersonField control={form.control} name="staffId" label="Staff member" people={staff} />
        <SelectField control={form.control} name="type" label="Type" options={Object.entries(leaveTypeLabel).map(([value, label]) => ({ value, label }))} />
        <div className="grid gap-4 sm:grid-cols-2">
          <DateField control={form.control} name="startDate" label="First day" />
          <DateField control={form.control} name="endDate" label="Last day" />
        </div>
        <SelectField control={form.control} name="partOfDay" label="Part of the day" options={Object.entries(partOfDayLabel).map(([value, label]) => ({ value, label }))} />
        <TextareaField control={form.control} name="reason" label="Reason (optional)" rows={2} />
      </form>
    </ResponsiveDialog>
  );
}
