import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { HouseholdGate, HouseholdProblem } from "@/features/households/components/HouseholdGate";
import { getMfaStatus } from "@/features/security/api";
import { MfaCard } from "@/features/security/components/SecurityScreens";

export const metadata: Metadata = { title: "Security" };

/** Two-step verification for this person (M4 Batch 6). Required for household owners. */
export default function HouseholdSecurityPage({ params }: { params: Promise<{ household: string }> }) {
  return (
    <HouseholdGate params={params} title="Security">
      {async ({ household, base }) => {
        const r = await getMfaStatus();
        if (!r.ok) return <HouseholdProblem base={base} problem={r.problem} title="Security" household={household} />;
        return (
          <div className="max-w-[720px] space-y-6">
            <PageHeader title="Security" description="Protect your sign-in. This applies to every CollabMint app you use." />
            <MfaCard status={r.data} />
          </div>
        );
      }}
    </HouseholdGate>
  );
}
