import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { can } from "@/features/businesses/labels";
import { localDateInZone } from "@/lib/format/date";
import { getClients, getMembers, getQuote, getResources, getServices } from "@/features/businesses/api";
import { FinanceNav, QuoteDetail } from "@/features/businesses/components/MoneyScreens";

export const metadata: Metadata = { title: "Quote" };

/** One quote: lines, answer, schedule, convert to invoice, history. */
export default function Page({ params }: { params: Promise<{ slug: string, quoteId: string }> }) {
  return (
    <BusinessGate params={params} title="Quote" anyOf={["finance.view", "bookings.manage"]}>
      {async ({ business, base }) => {
        const today = localDateInZone(new Date(), business.timeZone);
        const { quoteId } = await params;
        const q = await getQuote(business.id, quoteId);
        if (!q.ok) return <BusinessProblem base={base} problem={q.problem} title="Quote" business={business} />;
        const manage = can(business, "bookings.manage");
        const [clients, services, members, resources] = await Promise.all([can(business, "clients.view") ? getClients(business.id, null) : null, getServices(business.id), manage ? getMembers(business.id, null) : null, manage ? getResources(business.id, null) : null]);
        return (
          <div>
            <PageHeader title={`${q.data.number} · ${q.data.clientName}`} description={q.data.title} />
            <FinanceNav business={business} active="quotes" />
            <QuoteDetail business={business} quote={q.data} clients={clients && clients.ok ? clients.data : []} services={services && services.ok ? services.data : []} members={members && members.ok ? members.data : []} resources={resources && resources.ok ? resources.data : []} today={today} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
