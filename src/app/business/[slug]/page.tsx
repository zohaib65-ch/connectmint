import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDashboard } from "@/features/businesses/api";
import { BusinessDashboardScreen } from "@/features/businesses/components/BusinessDashboard";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";

export const metadata: Metadata = { title: "Overview" };

/** Daily overview: KPIs and owner widgets, "My day" for staff, the portal for customers. One call, shaped by role. */
export default function BusinessOverviewPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="Overview">
      {async ({ business, base, location }) => {
        // Customer Portal users have their own pages under /portal.
        if (business.viewer.role === "customer") redirect(`${base}/portal`);
        const d = await getDashboard(business.id, location);
        if (!d.ok) return <BusinessProblem base={base} problem={d.problem} title="Overview" business={business} />;
        return <BusinessDashboardScreen business={business} data={d.data} />;
      }}
    </BusinessGate>
  );
}
