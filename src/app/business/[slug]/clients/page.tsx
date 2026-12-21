import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getClients } from "@/features/businesses/api";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { ClientsNav } from "@/features/businesses/components/CustomerScreens";
import { ClientsScreen } from "@/features/businesses/components/WorkScreens";

export const metadata: Metadata = { title: "Clients" };

/** The people and companies the business works for. */
export default function BusinessClientsPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="Clients" permission="clients.view" module="clients">
      {async ({ business, base, location }) => {
        const clients = await getClients(business.id, location);
        if (!clients.ok) return <BusinessProblem base={base} problem={clients.problem} title="Clients" business={business} />;
        return (
          <div>
            <PageHeader title="Clients" description="Who you work for, with their bookings and what they've paid." />
            <ClientsNav business={business} active="clients" overdue={clients.data.reduce((n, c) => n + c.followUps.overdue, 0)} />
            <ClientsScreen business={business} clients={clients.data} location={location} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
