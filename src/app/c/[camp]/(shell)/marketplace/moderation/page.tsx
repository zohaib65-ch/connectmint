import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ProblemView } from "@/features/common/ProblemView";
import { getConnectModeration } from "@/features/connect/api";
import { CampMarketTabs, campConnect } from "@/features/connect/components/CampMarketTabs";
import { ModerationScreen } from "@/features/connect/components/GrantScreens";

export const metadata: Metadata = { title: "Marketplace moderation" };

/** Camp admins approve or hide provider listings for this camp and handle residents' reports. */
export default function CampModerationPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="marketplace">
      {async (ctx) => {
        const cc = campConnect(ctx);
        const r = await getConnectModeration(cc.side);
        if (!r.ok) return <ProblemView ctx={ctx} problem={r.problem} title="Marketplace moderation" breadcrumbs={[]} feature="marketplace" featureName="Marketplace" denied="Only camp admins moderate marketplace listings." errorTitle="We couldn't load the moderation queue. Try again." />;
        return (
          <div className="space-y-6">
            <PageHeader title="Marketplace moderation" description="Approve or hide provider listings for your camp, and act on reports." />
            <CampMarketTabs ctx={ctx} active="moderation" />
            <ModerationScreen side={cc.side} data={r.data} base={`${cc.base}/moderation`} />
          </div>
        );
      }}
    </SectionGate>
  );
}
