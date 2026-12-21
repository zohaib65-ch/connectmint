import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { localDateInZone } from "@/lib/format/date";
import { getClients, getFollowUps, getMembers } from "@/features/businesses/api";
import { ClientsNav, FollowUpsScreen } from "@/features/businesses/components/CustomerScreens";

export const metadata: Metadata = { title: "Follow-ups" };

/** Follow-ups with due dates; overdue ones are flagged. */
export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="Follow-ups" permission="clients.view" module="clients">
      {async ({ business, base, location }) => {
        const today = localDateInZone(new Date(), business.timeZone);
        const [r, clients, members] = await Promise.all([getFollowUps(business.id, location), getClients(business.id, location), getMembers(business.id, location)]);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Follow-ups" business={business} />;
        return (
          <div>
            <PageHeader title="Clients" description="Reminders to call, email or visit a client." />
            <ClientsNav business={business} active="follow-ups" />
            <FollowUpsScreen business={business} followUps={r.data} clients={clients.ok ? clients.data : []} members={members.ok ? members.data : []} today={today} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
