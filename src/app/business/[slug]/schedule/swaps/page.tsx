import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getSchedule, getSwaps } from "@/features/businesses/api";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { ScheduleNav, SwapsScreen } from "@/features/businesses/components/ScheduleScreens";
import { addDays } from "@/features/home-connect/labels";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Shift swaps" };

/** Swap requests: staff ask to hand a shift to a colleague; a manager approves once the rules pass for the taker. */
export default function BusinessSwapsPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="Shift swaps" permission="schedule.view" module="scheduling">
      {async ({ business, base, location }) => {
        const today = localDateInZone(new Date(), business.timeZone);
        const [swaps, upcoming] = await Promise.all([getSwaps(business.id, location), getSchedule(business.id, { from: today, to: addDays(today, 27) }, location)]);
        if (!swaps.ok) return <BusinessProblem base={base} problem={swaps.problem} title="Shift swaps" business={business} />;
        const now = new Date().toISOString();
        const asked = new Set(swaps.data.filter((s) => s.status === "pending").map((s) => s.shift.id));
        const mine = upcoming.ok ? upcoming.data.shifts.filter((s) => s.memberId === business.viewer.memberId && s.start > now && !asked.has(s.id)) : [];
        return (
          <div>
            <PageHeader title="Schedule" description="Hand a shift to a colleague. A manager approves it, and the rules are checked for the person taking it." />
            <ScheduleNav business={business} active="swaps" swaps={swaps.data.filter((s) => s.status === "pending").length} />
            <SwapsScreen business={business} swaps={swaps.data} myShifts={mine} colleagues={upcoming.ok ? upcoming.data.staff : []} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
