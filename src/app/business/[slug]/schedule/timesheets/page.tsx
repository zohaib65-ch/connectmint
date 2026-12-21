import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getTimesheets } from "@/features/businesses/api";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { ScheduleNav, TimesheetsScreen } from "@/features/businesses/components/ScheduleScreens";
import { can } from "@/features/businesses/labels";
import { addDays } from "@/features/home-connect/labels";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Timesheets" };

const monday = (d: string) => addDays(d, -((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7));

/** Hours from clock-ins, by week (`?week=`). Staff send theirs; managers approve or send back. */
export default function BusinessTimesheetsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ week?: string }> }) {
  return (
    <BusinessGate params={params} title="Timesheets" permission="schedule.view" module="timesheets">
      {async ({ business, base, location }) => {
        const sp = await searchParams;
        const today = localDateInZone(new Date(), business.timeZone);
        // Managers land on last week (the one waiting for approval); staff on this week.
        const fallback = can(business, "schedule.manage") ? addDays(monday(today), -7) : monday(today);
        const week = sp.week && /^\d{4}-\d{2}-\d{2}$/.test(sp.week) ? monday(sp.week) : fallback;
        const r = await getTimesheets(business.id, week, location);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Timesheets" business={business} />;
        return (
          <div>
            <PageHeader title="Schedule" description={can(business, "schedule.manage") ? "Hours worked against hours planned. Approve them for payroll." : "Your hours from clock-ins. Send each week for approval."} />
            <ScheduleNav business={business} active="timesheets" />
            <TimesheetsScreen business={business} sheets={r.data} week={week} today={today} base={base} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
