import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getAnalytics, getBookings, getDashboard, getInvoices, getMembers, getTasks } from "@/features/businesses/api";
import { AnalyticsScreen } from "@/features/businesses/components/AnalyticsScreens";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { localDateInZone } from "@/lib/format/date";
import { BusinessGate, BusinessPlanGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { ReportsScreen } from "@/features/businesses/components/FinanceScreens";
import { can, moduleOn } from "@/features/businesses/labels";

export const metadata: Metadata = { title: "Reports" };

/**
 * Analytics (attendance, labour, tasks, profitability; consolidated on Enterprise) with date range and location filters
 * (`?from=&to=&location=`), and the business overview charts (`?tab=overview`). Business Team and up.
 */
export default function BusinessReportsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ tab?: string; from?: string; to?: string; location?: string }> }) {
  return (
    <BusinessGate params={params} title="Reports" permission="reports.view" module="reports">
      {async ({ business: b, base, location: shellLocation }) => {
        const sp = await searchParams;
        const tabs = [
          { id: "analytics", label: "Analytics", href: `${base}/reports` },
          { id: "overview", label: "Business overview", href: `${base}/reports?tab=overview` },
        ];
        if (sp.tab !== "overview") {
          const loc = sp.location && b.locations.some((l) => l.id === sp.location) ? sp.location : null;
          const a = await getAnalytics(b.id, { from: sp.from, to: sp.to }, loc ?? shellLocation);
          if (!a.ok) return <BusinessProblem base={base} problem={a.problem} title="Reports" business={b} />;
          return (
            <div className="space-y-6">
              <PageHeader title="Reports" description="Attendance, labour cost, task completion and service profitability." />
              <NavTabs label="Reports" active="analytics" tabs={tabs} scroll />
              <AnalyticsScreen business={b} data={a.data} locationParam={loc ?? shellLocation ?? undefined} consolidatedGate={<BusinessPlanGate business={b} feature="consolidated_reporting" />} today={localDateInZone(new Date(), b.timeZone)} />
            </div>
          );
        }
        const location = shellLocation;
        const [d, bookings, tasks, members, invoices] = await Promise.all([
          getDashboard(b.id, location),
          moduleOn(b, "bookings") && can(b, "bookings.view") ? getBookings(b.id, location) : Promise.resolve(null),
          moduleOn(b, "tasks") && can(b, "tasks.view") ? getTasks(b.id, location) : Promise.resolve(null),
          can(b, "team.view") ? getMembers(b.id, location) : Promise.resolve(null),
          moduleOn(b, "invoicing") && can(b, "finance.view") ? getInvoices(b.id, location) : Promise.resolve(null),
        ]);
        if (!d.ok) return <BusinessProblem base={base} problem={d.problem} title="Reports" business={b} />;
        return (
          <div className="space-y-6">
            <PageHeader title="Reports" description={location ? "For the location you picked. Switch to all locations in the top bar." : "Across all the locations you can see."} />
            <NavTabs label="Reports" active="overview" tabs={tabs} scroll />
            <ReportsScreen
              business={b}
              dashboard={d.data}
              bookings={bookings && bookings.ok ? bookings.data.bookings : []}
              tasks={tasks && tasks.ok ? tasks.data : []}
              members={members && members.ok ? members.data : []}
              invoices={invoices && invoices.ok ? invoices.data : null}
            />
          </div>
        );
      }}
    </BusinessGate>
  );
}
