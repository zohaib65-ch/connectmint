import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { getConnectGrants } from "@/features/connect/api";
import { GrantsScreen } from "@/features/connect/components/GrantScreens";

export const metadata: Metadata = { title: "Integrations" };

/** Integration grants where this business is the destination: scopes, who authorised, expiry, status, revoke, audit. */
export default function BusinessIntegrationsPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="Integrations" permission="bookings.view">
      {async ({ business, base }) => {
        const side = { suite: "businessconnect" as const, tenantId: business.id };
        const r = await getConnectGrants(side);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Integrations" business={business} />;
        return (
          <div className="space-y-6">
            <PageHeader title="Integrations" description="Camps and households that share information with you, exactly what they approved, and the full history." />
            <GrantsScreen side={side} data={r.data} base={`${base}/integrations`} requestBase={`${base}/marketplace`} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
