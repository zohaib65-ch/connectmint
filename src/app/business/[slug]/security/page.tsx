import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { getMfaStatus } from "@/features/security/api";
import { MfaCard } from "@/features/security/components/SecurityScreens";

export const metadata: Metadata = { title: "Security" };

/** Two-step verification for this person (M4 Batch 6). Required for owners, admins and finance. */
export default function BusinessSecurityPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="Security">
      {async ({ business, base }) => {
        const r = await getMfaStatus();
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Security" business={business} />;
        return (
          <div className="max-w-[720px] space-y-6">
            <PageHeader title="Security" description="Protect your sign-in. This applies to every CollabMint app you use." />
            <MfaCard status={r.data} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
