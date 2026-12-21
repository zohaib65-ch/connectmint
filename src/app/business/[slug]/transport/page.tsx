import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { getConnectTransport } from "@/features/connect/api";
import { ProviderTransport } from "@/features/connect/components/TransportScreens";

export const metadata: Metadata = { title: "Transport" };

/** Transport provider: linked camp routes (stops, times, rider counts only), driver and vehicle assignment, fleet maintenance. */
export default function BusinessTransportPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="Transport" permission="bookings.view">
      {async ({ business, base }) => {
        const r = await getConnectTransport({ suite: "businessconnect", tenantId: business.id });
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Transport" business={business} />;
        return (
          <div className="space-y-6">
            <PageHeader title="Transport" description="Routes camps have linked to you, who drives them, and your fleet." />
            <ProviderTransport businessId={business.id} base={`${base}/transport`} data={r.data} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
