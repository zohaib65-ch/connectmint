import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { localDateInZone } from "@/lib/format/date";
import { getAppointments, getClients, getMembers } from "@/features/businesses/api";
import { AppointmentsScreen, ClientsNav } from "@/features/businesses/components/CustomerScreens";

export const metadata: Metadata = { title: "Appointments" };

/** Client appointments (meetings, site surveys, calls). */
export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="Appointments" permission="clients.view" module="clients">
      {async ({ business, base, location }) => {
        const today = localDateInZone(new Date(), business.timeZone);
        const [r, clients, members] = await Promise.all([getAppointments(business.id, location), getClients(business.id, location), getMembers(business.id, location)]);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Appointments" business={business} />;
        return (
          <div>
            <PageHeader title="Clients" description="Meetings and site visits with clients, separate from jobs." />
            <ClientsNav business={business} active="appointments" />
            <AppointmentsScreen business={business} appointments={r.data} clients={clients.ok ? clients.data : []} members={members.ok ? members.data : []} today={today} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
