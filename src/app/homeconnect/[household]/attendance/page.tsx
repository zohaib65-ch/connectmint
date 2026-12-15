import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { getHcAttendance, getHcLeaveBalances, getHcTimesheet } from "@/features/home-connect/api";
import { AttendanceScreen } from "@/features/home-connect/components/AttendanceScreen";
import { addDays } from "@/features/home-connect/labels";
import { AttendanceReportTab, LeaveBalancesTab, TimesheetsTab } from "@/features/households/components/FullAttendance";
import { FullHcGate } from "@/features/households/components/FullHcGate";
import { HouseholdProblem } from "@/features/households/components/HouseholdGate";

export const metadata: Metadata = { title: "Attendance and leave" };

type Search = { tab?: string; from?: string; staff?: string; page?: string; leave?: string; leave_status?: string; view?: string; weeks?: string; year?: string };
const isDate = (v?: string) => Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v));
const EXTRA = ["timesheets", "reports", "balances"];
function mondayOf(date: string) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/**
 * Check-ins and corrections, leave requests with approval (shared with Lite), and for a standalone household:
 * timesheets, an attendance report and leave balances. Approved leave feeds each task's leave rule.
 */
export default function HouseholdAttendancePage({ params, searchParams }: { params: Promise<{ household: string }>; searchParams: Promise<Search> }) {
  return (
    <FullHcGate params={params} title="Attendance and leave" permission="staff.manage">
      {async (ctx) => {
        const sp = await searchParams;
        const tab = EXTRA.includes(sp.tab ?? "") ? sp.tab! : sp.tab === "leave" || sp.leave ? "leave" : "log";
        const leaveStatus = sp.leave_status === "decided" ? "decided" : "pending";
        const from = isDate(sp.from) ? sp.from! : addDays(ctx.hc.today, -6);
        const r = await getHcAttendance(ctx.scope, { from: EXTRA.includes(tab) ? addDays(ctx.hc.today, -6) : from, to: EXTRA.includes(tab) ? ctx.hc.today : addDays(from, 6), staffId: sp.staff || undefined, page: Math.max(1, Number(sp.page) || 1), leave: leaveStatus });
        if (!r.ok) return <HouseholdProblem base={ctx.base} problem={r.problem} title="Attendance and leave" household={ctx.household} />;
        const fullCtx = { campId: ctx.scope, timeZone: ctx.hc.timeZone, manager: ctx.hc.manager, today: ctx.hc.today };
        let extra: ReactNode = null;
        if (tab === "timesheets") {
          const weekFrom = mondayOf(isDate(sp.from) ? sp.from! : ctx.hc.today);
          const t = await getHcTimesheet(ctx.scope, { from: weekFrom, to: addDays(weekFrom, 6), staffId: sp.staff || undefined });
          extra = t.ok ? <TimesheetsTab ctx={fullCtx} sheet={t.data.sheet} people={t.data.people} view={sp.view === "daily" ? "daily" : "weekly"} staffId={sp.staff || undefined} /> : <HouseholdProblem base={ctx.base} problem={t.problem} title="Timesheets" household={ctx.household} header={false} />;
        } else if (tab === "reports") {
          const weeks = sp.weeks === "1" || sp.weeks === "8" ? Number(sp.weeks) : 4;
          const reportFrom = weeks === 1 ? mondayOf(ctx.hc.today) : addDays(ctx.hc.today, -(weeks * 7 - 1));
          const t = await getHcTimesheet(ctx.scope, { from: reportFrom, to: ctx.hc.today });
          extra = t.ok ? <AttendanceReportTab ctx={fullCtx} sheet={t.data.sheet} weeks={weeks} /> : <HouseholdProblem base={ctx.base} problem={t.problem} title="Attendance report" household={ctx.household} header={false} />;
        } else if (tab === "balances") {
          const thisYear = Number(ctx.hc.today.slice(0, 4));
          const year = Number(sp.year) === thisYear - 1 ? thisYear - 1 : thisYear;
          const b = await getHcLeaveBalances(ctx.scope, year);
          extra = b.ok ? <LeaveBalancesTab ctx={fullCtx} year={year} balances={b.data.balances} pending={b.data.pending} people={b.data.people} /> : <HouseholdProblem base={ctx.base} problem={b.problem} title="Leave balances" household={ctx.household} header={false} />;
        }
        return (
          <>
            <PageHeader title="Attendance and leave" description="Check-ins, timesheets and reports, leave balances and requests. Approved leave updates staff tasks by each task’s leave rule." />
            <AttendanceScreen
              ctx={{ campId: ctx.scope, householdId: ctx.household.id, timeZone: ctx.hc.timeZone, manager: ctx.hc.manager, today: ctx.hc.today }}
              tab={tab}
              range={{ from, to: addDays(from, 6) }}
              staffId={sp.staff || undefined}
              leaveStatus={leaveStatus}
              openLeaveId={sp.leave}
              log={r.data.log}
              leave={r.data.leave}
              people={r.data.people}
              extraTabs={[
                { id: "timesheets", label: "Timesheets" },
                { id: "reports", label: "Reports" },
                { id: "balances", label: "Leave balances" },
              ]}
              extra={extra}
            />
          </>
        );
      }}
    </FullHcGate>
  );
}
