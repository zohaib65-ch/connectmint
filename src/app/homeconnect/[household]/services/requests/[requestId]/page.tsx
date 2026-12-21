import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getConnectRequest } from "@/features/connect/api";
import { homeConnect } from "@/features/connect/components/HomeMarketTabs";
import { RequestDetail } from "@/features/connect/components/MarketplaceScreens";
import { HouseholdGate, HouseholdProblem } from "@/features/households/components/HouseholdGate";

export const metadata: Metadata = { title: "Service request" };

/** One household request: approve the quote, see approved schedule and service updates, verify completion, review the invoice. */
export default function HouseholdRequestPage({ params }: { params: Promise<{ household: string; requestId: string }> }) {
  return (
    <HouseholdGate params={params} title="Service request">
      {async ({ household, base }) => {
        const { requestId } = await params;
        const hc = homeConnect(household);
        const r = await getConnectRequest(hc.side, requestId);
        if (!r.ok) return <HouseholdProblem base={base} problem={r.problem} title="Service request" household={household} />;
        return (
          <div className="space-y-6">
            <PageHeader title={`${r.data.request.number} · ${r.data.request.title}`} breadcrumbs={[{ label: "Services", href: hc.base }, { label: "Requests", href: `${hc.base}?tab=requests` }]} />
            <RequestDetail ctx={hc} request={r.data.request} assign={null} />
          </div>
        );
      }}
    </HouseholdGate>
  );
}
