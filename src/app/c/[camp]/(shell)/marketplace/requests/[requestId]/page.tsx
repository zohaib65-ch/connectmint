import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ProblemView } from "@/features/common/ProblemView";
import { getConnectRequest } from "@/features/connect/api";
import { campConnect } from "@/features/connect/components/CampMarketTabs";
import { RequestDetail } from "@/features/connect/components/MarketplaceScreens";

export const metadata: Metadata = { title: "Marketplace request" };

/** One request, camp side: approve the quote (coordinators within their delegated limit), follow updates, verify, pay, review, close the event budget. */
export default function CampRequestPage({ params }: { params: Promise<{ camp: string; requestId: string }> }) {
  return (
    <SectionGate params={params} section="marketplace">
      {async (ctx) => {
        const { requestId } = await params;
        const cc = campConnect(ctx);
        const r = await getConnectRequest(cc.side, requestId);
        const crumbs = [{ label: "Marketplace", href: cc.base }, { label: "My requests", href: `${cc.base}?tab=requests` }];
        if (!r.ok) return <ProblemView ctx={ctx} problem={r.problem} title="Request" breadcrumbs={crumbs} feature="marketplace" featureName="Marketplace" denied="Only the person who sent this request, coordinators and camp admins can open it." notFound="This request doesn't exist or isn't yours." errorTitle="We couldn't load this request. Try again." backHref={`${cc.base}?tab=requests`} backLabel="Back to my requests" />;
        return (
          <div className="space-y-6">
            <PageHeader title={`${r.data.request.number} · ${r.data.request.title}`} breadcrumbs={crumbs} />
            <RequestDetail ctx={cc} request={r.data.request} assign={null} />
          </div>
        );
      }}
    </SectionGate>
  );
}
