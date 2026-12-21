import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getSchedule } from "@/features/businesses/api";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { RotaScreen, ScheduleNav } from "@/features/businesses/components/ScheduleScreens";
import { can } from "@/features/businesses/labels";
import { addDays } from "@/features/home-connect/labels";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Schedule" };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const monday = (d: string) => addDays(d, -((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7));

/** The rota: `?view=day`, `?date=` (any day in the week) and `?member=`; the location comes from the shell switcher. */
export default function BusinessSchedulePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ view?: string; date?: string; member?: string }> }) {
  return (
    <BusinessGate params={params} title="Schedule" permission="schedule.view" module="scheduling">
      {async ({ business, base, location }) => {
        const sp = await searchParams;
        const today = localDateInZone(new Date(), business.timeZone);
        const date = sp.date && DATE.test(sp.date) ? sp.date : today;
        const view = sp.view === "day" ? "day" : "week";
        const range = view === "day" ? { from: date, to: date } : { from: monday(date), to: addDays(monday(date), 6) };
        const r = await getSchedule(business.id, range, location);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Schedule" business={business} />;
        return (
          <div>
            <PageHeader title="Schedule" description={can(business, "schedule.manage") ? "Plan shifts by week or day. Every change is checked against your rules." : "Your shifts and your team's rota. Tap one of your shifts to ask for a swap."} />
            <ScheduleNav business={business} active="rota" swaps={r.data.pendingSwaps} />
            <RotaScreen business={business} schedule={r.data} view={view} date={date} member={sp.member ?? ""} location={location} today={today} base={base} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
