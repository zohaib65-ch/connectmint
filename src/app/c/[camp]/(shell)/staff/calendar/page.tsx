import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getStaffCalendar } from "@/features/home-connect/api";
import { hcProblem, StaffGate } from "@/features/home-connect/components/HcGate";
import { StaffNav } from "@/features/home-connect/components/HcNav";
import { StaffCalendar } from "@/features/home-connect/components/StaffCalendar";
import { addDays, isDate, mondayOf } from "@/features/home-connect/labels";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Work calendar" };

type Search = { household?: string; view?: string; date?: string };

/** STF-02 Work calendar across every household the staff member works for. */
export default async function StaffCalendarPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const view = sp.view === "month" || sp.view === "week" ? sp.view : "agenda";
  return (
    <StaffGate params={params} household={sp.household} title="Work calendar">
      {async (ctx) => {
        const today = localDateInZone(new Date(), ctx.timeZone);
        const anchor = isDate(sp.date) ? sp.date : today;
        const from = view === "month" ? mondayOf(`${anchor.slice(0, 7)}-01`) : view === "week" ? mondayOf(anchor) : anchor;
        const to = view === "month" ? addDays(from, 41) : addDays(from, 13);
        const r = await getStaffCalendar(ctx.campId, { from, to });
        const crumbs = [{ label: "My work", href: ctx.staffBase }, { label: "Work calendar" }];
        if (!r.ok) return hcProblem(ctx, r.problem, "Work calendar", { breadcrumbs: crumbs, errorTitle: "We couldn’t load your calendar" });
        const q = ctx.active.length > 1 ? `?household=${ctx.employer.householdId}` : "";
        return (
          <>
            <PageHeader title="Work calendar" description="Working hours, leave, tasks and shopping for every household you work for." breadcrumbs={crumbs} />
            <StaffNav ctx={ctx} active="calendar" />
            <StaffCalendar
              ctx={{ base: ctx.base, staffBase: ctx.staffBase, timeZone: ctx.timeZone, today, householdIds: ctx.active.map((e) => e.householdId), q }}
              view={view}
              anchor={anchor}
              range={{ from, to }}
              items={r.data}
              multiHousehold={ctx.active.length > 1}
            />
          </>
        );
      }}
    </StaffGate>
  );
}
