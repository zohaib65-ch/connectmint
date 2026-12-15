import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { getUpgradePreview } from "@/features/households/api";
import { UpgradeScreen } from "@/features/households/components/HouseholdBilling";
import { HouseholdGate, HouseholdProblem } from "@/features/households/components/HouseholdGate";

export const metadata: Metadata = { title: "Upgrade to full HomeConnect" };

/** M3 Lite → full upgrade on the same household id: shows what is kept, then confirms. Owner only. */
export default function HouseholdUpgradePage({ params }: { params: Promise<{ household: string }> }) {
  return (
    <HouseholdGate params={params} title="Upgrade" permission="billing.manage">
      {async ({ household, base }) => {
        if (household.subscription.plan !== "lite") redirect(`${base}/billing`);
        const r = await getUpgradePreview(household.id);
        if (!r.ok) return <HouseholdProblem base={base} problem={r.problem} title="Upgrade" household={household} />;
        return (
          <>
            <PageHeader title="Upgrade to full HomeConnect" description="More properties, family roles, staff documents and payroll, on the household you already have." />
            <UpgradeScreen household={household} preview={r.data} />
          </>
        );
      }}
    </HouseholdGate>
  );
}
