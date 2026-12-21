import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { localDateInZone } from "@/lib/format/date";
import { getClients, getContracts, getMembers, getServices } from "@/features/businesses/api";
import { BookingsNav, ContractsScreen } from "@/features/businesses/components/JobScreens";

export const metadata: Metadata = { title: "Contracts" };

/** Recurring service contracts: active, paused, ended. */
export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="Contracts" permission="bookings.manage" module="bookings">
      {async ({ business, base, location }) => {
        const today = localDateInZone(new Date(), business.timeZone);
        const [r, clients, services, members] = await Promise.all([getContracts(business.id, location), getClients(business.id, location), getServices(business.id), getMembers(business.id, location)]);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Contracts" business={business} />;
        return (
          <div>
            <PageHeader title="Bookings" description="Recurring service contracts. Visits are created two weeks ahead." />
            <BookingsNav business={business} active="contracts" />
            <ContractsScreen business={business} contracts={r.data} clients={clients && clients.ok ? clients.data : []} services={services && services.ok ? services.data : []} members={members && members.ok ? members.data : []} today={today} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
