import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { can } from "@/features/businesses/labels";
import { localDateInZone } from "@/lib/format/date";
import { getClients, getMembers, getResources, getServiceRequests, getServices } from "@/features/businesses/api";
import { BookingsNav, RequestsScreen } from "@/features/businesses/components/JobScreens";

export const metadata: Metadata = { title: "Service requests" };

/** Service requests: new, quoted, scheduled, declined. */
export default function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ new?: string; client?: string }> }) {
  return (
    <BusinessGate params={params} title="Service requests" anyOf={["bookings.manage", "clients.view"]} module="bookings">
      {async ({ business, base, location }) => {
        const today = localDateInZone(new Date(), business.timeZone);
        const manage = can(business, "bookings.manage");
        const [sp, r, clients, services, members, resources] = await Promise.all([searchParams, getServiceRequests(business.id, location), getClients(business.id, location), getServices(business.id), manage ? getMembers(business.id, location) : null, manage ? getResources(business.id, location) : null]);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Service requests" business={business} />;
        return (
          <div>
            <PageHeader title="Bookings" description="Requests from clients and the portal: quote them, schedule them or decline." />
            <BookingsNav business={business} active="requests" />
            <RequestsScreen business={business} requests={r.data} clients={clients && clients.ok ? clients.data : []} services={services && services.ok ? services.data : []} members={members && members.ok ? members.data : []} resources={resources && resources.ok ? resources.data : []} creating={sp.new === "1"} presetClient={sp.client} today={today} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
