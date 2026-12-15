import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getStaffCalendar } from "@/features/home-connect/api";
import { StaffCalendar } from "@/features/home-connect/components/StaffCalendar";
import { addDays, isDate, mondayOf } from "@/features/home-connect/labels";
import { StaffWorkGate, WorkProblem } from "@/features/households/components/StaffWork";
import { standaloneScope } from "@/lib/api/scope";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Schedule" };

type Search = { view?: string; date?: string };

/** Work calendar: working hours, leave, tasks and shopping for every household the person works for. */
export default function StaffWorkSchedulePage({ params, searchParams }: { params: Promise<{ household: string }>; searchParams: Promise<Search> }) {
  return (
    <StaffWorkGate params={params} title="Schedule">
      {async (ctx) => {
        const sp = await searchParams;
        const view = sp.view === "month" || sp.view === "week" ? sp.view : "agenda";
        const today = localDateInZone(new Date(), ctx.workplace.timeZone);
        const anchor = isDate(sp.date) ? sp.date : today;
        const from = view === "month" ? mondayOf(`${anchor.slice(0, 7)}-01`) : view === "week" ? mondayOf(anchor) : anchor;
        const to = view === "month" ? addDays(from, 41) : addDays(from, 13);
        // Each household is its own scope: load each one the person works for and show them together.
        const results = await Promise.all(ctx.active.map((w) => getStaffCalendar(standaloneScope(w.householdId), { from, to })));
        const failed = results.find((r) => !r.ok);
        if (failed && !failed.ok) return <WorkProblem problem={failed.problem} title="Schedule" base={ctx.base} />;
        const items = results.flatMap((r) => (r.ok ? r.data : []));
        const workBase = Object.fromEntries(ctx.active.map((w) => [w.householdId, `/homeconnect/work/${w.slug}`]));
        return (
          <>
            <PageHeader title="Schedule" description={ctx.active.length > 1 ? "Working hours, leave, tasks and shopping for every household you work for." : `Working hours, leave, tasks and shopping for ${ctx.workplace.name}.`} />
            <StaffCalendar
              ctx={{ base: ctx.base, staffBase: ctx.base, calendarHref: `${ctx.base}/schedule`, timeZone: ctx.workplace.timeZone, today, householdIds: ctx.active.map((w) => w.householdId), q: "", workBase }}
              view={view}
              anchor={anchor}
              range={{ from, to }}
              items={items}
              multiHousehold={ctx.active.length > 1}
            />
          </>
        );
      }}
    </StaffWorkGate>
  );
}
