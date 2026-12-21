import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { can } from "@/features/businesses/labels";
import { getClients, getJobs, getServices } from "@/features/businesses/api";
import { BookingsNav, JobsScreen } from "@/features/businesses/components/JobScreens";

export const metadata: Metadata = { title: "Jobs" };

/** Work orders: list and status board, scan a job QR (`?checkin=`) to open it. */
export default function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ view?: string; status?: string; new?: string; checkin?: string }> }) {
  return (
    <BusinessGate params={params} title="Jobs" permission="bookings.view" module="bookings">
      {async ({ business, base, location }) => {
        const [sp, r, clients, services] = await Promise.all([searchParams, getJobs(business.id, location), can(business, "clients.view") ? getClients(business.id, location) : null, getServices(business.id)]);
        if (sp.checkin) {
          const hit = r.ok ? r.data.find((j) => j.checkInCode === sp.checkin) : undefined;
          const { redirect } = await import("next/navigation");
          redirect(hit ? `${base}/bookings/jobs/${hit.id}?code=${encodeURIComponent(sp.checkin)}` : `${base}/bookings/jobs?scan=unknown`);
        }
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Jobs" business={business} />;
        return (
          <div>
            <PageHeader title="Bookings" description={can(business, "bookings.manage") ? "Work orders from request to verified." : "Jobs assigned to you. Check in at the site."} />
            <BookingsNav business={business} active="jobs" />
            <JobsScreen business={business} jobs={r.data} clients={clients && clients.ok ? clients.data : []} services={services && services.ok ? services.data : []} view={sp.view === "board" ? "board" : "list"} initialStatus={sp.status} creating={sp.new === "1"} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
