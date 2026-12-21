import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { localDateInZone } from "@/lib/format/date";
import { getClientProfile, getMembers } from "@/features/businesses/api";
import { ClientProfileScreen } from "@/features/businesses/components/CustomerScreens";

export const metadata: Metadata = { title: "Client" };

/** Client profile: contacts, history (bookings, jobs, quotes, invoices), notes, follow-ups. `?tab=` */
export default function Page({ params, searchParams }: { params: Promise<{ slug: string, clientId: string }>; searchParams: Promise<{ tab?: string }> }) {
  return (
    <BusinessGate params={params} title="Client" permission="clients.view" module="clients">
      {async ({ business, base }) => {
        const today = localDateInZone(new Date(), business.timeZone);
        const { clientId } = await params;
        const [sp, p, members] = await Promise.all([searchParams, getClientProfile(business.id, clientId), getMembers(business.id, null)]);
        if (!p.ok) return <BusinessProblem base={base} problem={p.problem} title="Client" business={business} />;
        const tab = sp.tab === "history" || sp.tab === "notes" ? sp.tab : "overview";
        return (
          <div>
            <PageHeader title={p.data.client.name} description={p.data.client.email ?? "Client profile"} />
            <ClientProfileScreen business={business} profile={p.data} members={members.ok ? members.data : []} tab={tab} today={today} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
