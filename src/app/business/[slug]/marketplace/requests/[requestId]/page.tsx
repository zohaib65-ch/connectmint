import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { getConnectRequest } from "@/features/connect/api";
import { RequestDetail } from "@/features/connect/components/MarketplaceScreens";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Marketplace request" };

/** One marketplace request, provider side: quote, schedule and assign staff, updates (shared or internal), invoice. */
export default function BusinessMarketplaceRequestPage({ params }: { params: Promise<{ slug: string; requestId: string }> }) {
  return (
    <BusinessGate params={params} title="Marketplace request" permission="bookings.view">
      {async ({ business, base }) => {
        const { requestId } = await params;
        const side = { suite: "businessconnect" as const, tenantId: business.id };
        const r = await getConnectRequest(side, requestId);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Marketplace request" business={business} />;
        return (
          <div className="space-y-6">
            <PageHeader title={`${r.data.request.number} · ${r.data.request.title}`} breadcrumbs={[{ label: "Marketplace", href: `${base}/marketplace` }]} />
            <RequestDetail ctx={{ side, base: `${base}/marketplace`, kinds: [], today: localDateInZone(new Date(), business.timeZone) }} request={r.data.request} assign={r.data.assign} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
