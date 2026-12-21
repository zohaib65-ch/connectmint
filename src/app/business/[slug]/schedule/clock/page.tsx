import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getCheckInPoster, getClockState } from "@/features/businesses/api";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { ClockScreen, ScheduleNav } from "@/features/businesses/components/ScheduleScreens";
import { can } from "@/features/businesses/labels";

export const metadata: Metadata = { title: "Clock in" };

/** Clock in and out (QR at the site, or the app). Managers also get each location's check-in poster. `?location=` presets the site. */
export default function BusinessClockPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ location?: string }> }) {
  return (
    <BusinessGate params={params} title="Clock in" permission="schedule.view" module="scheduling">
      {async ({ business, base, location }) => {
        const [sp, state] = await Promise.all([searchParams, getClockState(business.id)]);
        if (!state.ok) return <BusinessProblem base={base} problem={state.problem} title="Clock in" business={business} />;
        // Posters for the manager's own locations (the API answers 404 for others, which are dropped).
        const sites = can(business, "schedule.manage") ? business.locations.filter((l) => !l.paused && (!location || l.id === location)) : [];
        const posters = (await Promise.all(sites.map((l) => getCheckInPoster(business.id, l.id)))).flatMap((p) => (p.ok ? [p.data] : []));
        return (
          <div>
            <PageHeader title="Schedule" description="Clock in when you arrive and out when you leave. Your hours go on your timesheet." />
            <ScheduleNav business={business} active="clock" />
            <ClockScreen business={business} state={state.data} posters={posters} presetLocation={sp.location} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
