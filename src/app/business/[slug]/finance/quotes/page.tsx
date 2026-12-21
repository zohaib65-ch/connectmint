import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { can } from "@/features/businesses/labels";
import { localDateInZone } from "@/lib/format/date";
import { getClients, getQuotes, getServices } from "@/features/businesses/api";
import { FinanceNav, QuotesScreen } from "@/features/businesses/components/MoneyScreens";

export const metadata: Metadata = { title: "Quotes" };

/** Quotes (estimates) in every status. */
export default function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ new?: string; client?: string; status?: string }> }) {
  return (
    <BusinessGate params={params} title="Quotes" anyOf={["finance.view", "bookings.manage"]}>
      {async ({ business, base, location }) => {
        const today = localDateInZone(new Date(), business.timeZone);
        const [sp, r, clients, services] = await Promise.all([searchParams, getQuotes(business.id, location), can(business, "clients.view") ? getClients(business.id, location) : null, getServices(business.id)]);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Quotes" business={business} />;
        return (
          <div>
            <PageHeader title="Finance" description="Quotes and estimates: send them, record the answer, schedule and invoice the work." />
            <FinanceNav business={business} active="quotes" />
            <QuotesScreen business={business} quotes={r.data} clients={clients && clients.ok ? clients.data : []} services={services && services.ok ? services.data : []} creating={sp.new === "1"} presetClient={sp.client} today={today} initialStatus={sp.status} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
