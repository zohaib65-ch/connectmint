import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ProblemView } from "@/features/common/ProblemView";
import { getConnectGrants } from "@/features/connect/api";
import { CampMarketTabs, campConnect, isCampAdmin } from "@/features/connect/components/CampMarketTabs";
import { GrantsScreen } from "@/features/connect/components/GrantScreens";

export const metadata: Metadata = { title: "Integrations" };

/** Integration grants from this camp (admins see all; others see the ones they authorised) plus shared calendars from households. */
export default function CampGrantsPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="marketplace">
      {async (ctx) => {
        const cc = campConnect(ctx);
        const r = await getConnectGrants(cc.side);
        if (!r.ok) return <ProblemView ctx={ctx} problem={r.problem} title="Integrations" breadcrumbs={[]} feature="marketplace" featureName="Marketplace" denied="Integrations are for residents and camp admins." errorTitle="We couldn't load integrations. Try again." />;
        return (
          <div className="space-y-6">
            <PageHeader title="Integrations" description={isCampAdmin(ctx) ? "Every connection between this camp and businesses or households: what's shared, who approved it, and its history." : "Connections you approved: what's shared, until when, and its history."} />
            <CampMarketTabs ctx={ctx} active="grants" />
            <GrantsScreen side={cc.side} data={r.data} base={`${cc.base}/grants`} requestBase={`${cc.base}?tab=requests`} />
          </div>
        );
      }}
    </SectionGate>
  );
}
