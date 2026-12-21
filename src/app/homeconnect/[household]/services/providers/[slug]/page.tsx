import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getConnectProvider } from "@/features/connect/api";
import { homeConnect } from "@/features/connect/components/HomeMarketTabs";
import { ProviderView } from "@/features/connect/components/MarketplaceScreens";
import { HouseholdGate, HouseholdProblem } from "@/features/households/components/HouseholdGate";

export const metadata: Metadata = { title: "Provider" };

/** A provider's profile in HomeConnect: services, photos, reviews; request a one-off or recurring service after consent. */
export default function HouseholdProviderPage({ params }: { params: Promise<{ household: string; slug: string }> }) {
  return (
    <HouseholdGate params={params} title="Provider">
      {async ({ household, base }) => {
        const { slug } = await params;
        const hc = homeConnect(household);
        const r = await getConnectProvider(hc.side, slug);
        if (!r.ok) return <HouseholdProblem base={base} problem={r.problem} title="Provider" household={household} />;
        return (
          <div className="space-y-6">
            <PageHeader title={r.data.name} description={`${r.data.industry} · ${r.data.city}`} breadcrumbs={[{ label: "Services", href: hc.base }]} />
            <ProviderView ctx={hc} provider={r.data} />
          </div>
        );
      }}
    </HouseholdGate>
  );
}
