import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ProblemView } from "@/features/common/ProblemView";
import { getConnectProvider } from "@/features/connect/api";
import { campConnect } from "@/features/connect/components/CampMarketTabs";
import { ProviderView } from "@/features/connect/components/MarketplaceScreens";

export const metadata: Metadata = { title: "Provider" };

/** A provider's profile in CampConnect: photos, services, reviews; request a quote after the consent step; report. */
export default function CampProviderPage({ params }: { params: Promise<{ camp: string; slug: string }> }) {
  return (
    <SectionGate params={params} section="marketplace">
      {async (ctx) => {
        const { slug } = await params;
        const cc = campConnect(ctx);
        const r = await getConnectProvider(cc.side, slug);
        const crumbs = [{ label: "Marketplace", href: cc.base }];
        if (!r.ok) return <ProblemView ctx={ctx} problem={r.problem} title="Provider" breadcrumbs={crumbs} feature="marketplace" featureName="Marketplace" denied="The marketplace is for residents and camp admins." notFound="This provider isn't listed for your camp." errorTitle="We couldn't load this provider. Try again." backHref={cc.base} backLabel="Back to the marketplace" />;
        return (
          <div className="space-y-6">
            <PageHeader title={r.data.name} description={`${r.data.industry} · ${r.data.city}`} breadcrumbs={crumbs} />
            <ProviderView ctx={cc} provider={r.data} />
          </div>
        );
      }}
    </SectionGate>
  );
}
