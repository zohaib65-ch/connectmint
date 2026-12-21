import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { localDateInZone } from "@/lib/format/date";
import { getInquiries, getMembers } from "@/features/businesses/api";
import { ClientsNav, InquiriesScreen } from "@/features/businesses/components/CustomerScreens";

export const metadata: Metadata = { title: "Inquiries" };

/** Inquiries (leads): new, contacted, won (converted to a client), lost. */
export default function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ new?: string }> }) {
  return (
    <BusinessGate params={params} title="Inquiries" permission="clients.view" module="clients">
      {async ({ business, base, location }) => {
        const today = localDateInZone(new Date(), business.timeZone);
        const [sp, r, members] = await Promise.all([searchParams, getInquiries(business.id, location), getMembers(business.id, location)]);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Inquiries" business={business} />;
        return (
          <div>
            <PageHeader title="Clients" description="New enquiries from phone, email, website and referrals." />
            <ClientsNav business={business} active="inquiries" />
            <InquiriesScreen business={business} inquiries={r.data} members={members.ok ? members.data : []} today={today} creating={sp.new === "1"} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
