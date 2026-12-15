import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { getRewards } from "@/features/households/api";
import { HouseholdGate, HouseholdProblem } from "@/features/households/components/HouseholdGate";
import { RewardsScreen, type RewardsTab } from "@/features/households/components/Rewards";
import { rewardsTabs } from "@/features/households/ops-tabs";
import { can, hasFeature } from "@/features/households/labels";

export const metadata: Metadata = { title: "Rewards" };

/** M3 Batch 3 rewards and bonuses: rules and points, who meets a rule now, bonuses approved into payroll. */
export default function HouseholdRewardsPage({ params, searchParams }: { params: Promise<{ household: string }>; searchParams: Promise<{ tab?: string }> }) {
  return (
    <HouseholdGate params={params} title="Rewards" permission="staff.manage">
      {async ({ household, base }) => {
        const sp = await searchParams;
        const tab: RewardsTab = sp.tab === "bonuses" || sp.tab === "rules" ? sp.tab : "overview";
        const r = await getRewards(household.id);
        if (!r.ok) return <HouseholdProblem base={base} problem={r.problem} title="Rewards" household={household} />;
        const payroll = can(household, "payroll.view") && hasFeature(household, "hc.payroll");
        return (
          <>
            <PageHeader title="Rewards" description="Recognise good work with points, and bonuses that flow into payroll once a manager approves them." />
            <div className="grid gap-4">
              <NavTabs label="Rewards" tabs={rewardsTabs(base, r.data.bonuses.filter((b) => b.status === "pending").length)} active={tab} />
              <RewardsScreen ctx={{ householdId: household.id, currency: household.currency, payrollHref: payroll ? `${base}/payroll` : undefined }} data={r.data} tab={tab} />
            </div>
          </>
        );
      }}
    </HouseholdGate>
  );
}
