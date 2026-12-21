import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getScheduleHistory } from "@/features/businesses/api";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { HistoryScreen, ScheduleNav } from "@/features/businesses/components/ScheduleScreens";

export const metadata: Metadata = { title: "Schedule history" };

/** Every saved change (shifts, swaps, timesheet decisions) and every attempt a rule blocked, newest first. */
export default function BusinessScheduleHistoryPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="Schedule history" permission="schedule.manage" module="scheduling">
      {async ({ business, base, location }) => {
        const r = await getScheduleHistory(business.id, location);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Schedule history" business={business} />;
        return (
          <div>
            <PageHeader title="Schedule" description="Who changed what, and what the rules stopped." />
            <ScheduleNav business={business} active="history" />
            <HistoryScreen business={business} changes={r.data} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
