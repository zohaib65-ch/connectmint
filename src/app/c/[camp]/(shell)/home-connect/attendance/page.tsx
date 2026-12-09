import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getHcAttendance } from "@/features/home-connect/api";
import { AttendanceScreen } from "@/features/home-connect/components/AttendanceScreen";
import { HcGate, hcProblem } from "@/features/home-connect/components/HcGate";
import { HcNav } from "@/features/home-connect/components/HcNav";
import { addDays, isDate } from "@/features/home-connect/labels";

export const metadata: Metadata = { title: "Check-ins and leave" };

type Search = { tab?: string; from?: string; staff?: string; page?: string; leave_status?: string; leave?: string };

/** HCL-09 Staff check-ins and leave requests. `?leave=` opens a pending request for a decision. */
export default async function AttendancePage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const tab = sp.tab === "leave" || sp.leave ? "leave" : "log";
  const leaveStatus = sp.leave_status === "decided" ? "decided" : "pending";
  return (
    <HcGate params={params} title="Check-ins and leave">
      {async (ctx) => {
        const crumbs = [{ label: "My household", href: ctx.hcBase }, { label: "Check-ins and leave" }];
        const from = isDate(sp.from) ? sp.from : addDays(ctx.summary.date, -6);
        const to = addDays(from, 6);
        const r = await getHcAttendance(ctx.campId, { from, to, staffId: sp.staff || undefined, page: Math.max(1, Number(sp.page) || 1), leave: leaveStatus });
        if (!r.ok) return hcProblem(ctx, r.problem, "Check-ins and leave", { breadcrumbs: crumbs, errorTitle: "We couldn’t load check-ins and leave" });
        return (
          <>
            <PageHeader title="Check-ins and leave" description="When staff checked in and out, and leave to approve. Approved leave updates their tasks." breadcrumbs={crumbs} />
            <HcNav ctx={ctx} active="attendance" />
            <AttendanceScreen
              ctx={{ campId: ctx.campId, householdId: ctx.householdId, timeZone: ctx.timeZone, manager: ctx.manager, today: ctx.summary.date }}
              tab={tab}
              range={{ from, to }}
              staffId={sp.staff || undefined}
              leaveStatus={leaveStatus}
              openLeaveId={sp.leave}
              log={r.data.log}
              leave={r.data.leave}
              people={r.data.people}
            />
          </>
        );
      }}
    </HcGate>
  );
}
