import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getConnectGrants } from "@/features/connect/api";
import { HomeMarketTabs, homeConnect } from "@/features/connect/components/HomeMarketTabs";
import { GrantsScreen } from "@/features/connect/components/GrantScreens";
import { HouseholdGate, HouseholdProblem } from "@/features/households/components/HouseholdGate";

export const metadata: Metadata = { title: "Integrations" };

/** Every connection from this household: service providers (BusinessConnect) and the shared calendar with a camp (M3). */
export default function HouseholdIntegrationsPage({ params }: { params: Promise<{ household: string }> }) {
  return (
    <HouseholdGate params={params} title="Integrations">
      {async ({ household, base }) => {
        const hc = homeConnect(household);
        const r = await getConnectGrants(hc.side);
        if (!r.ok) return <HouseholdProblem base={base} problem={r.problem} title="Integrations" household={household} />;
        return (
          <div className="space-y-6">
            <PageHeader title="Integrations" description="Who this household shares with, exactly what, until when, and the full history. Revoke any time." />
            <HomeMarketTabs h={household} active="grants" />
            <GrantsScreen side={hc.side} data={r.data} base={`${base}/integrations`} requestBase={`${hc.base}?tab=requests`} />
          </div>
        );
      }}
    </HouseholdGate>
  );
}
