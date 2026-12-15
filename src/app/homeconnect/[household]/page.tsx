import type { Metadata } from "next";
import { HouseholdGate, HouseholdProblem } from "@/features/households/components/HouseholdGate";
import { HouseholdOverview } from "@/features/households/components/HouseholdOverview";
import { getHouseholdStaff, getHouseholdTasks, getMonthlyPayroll, getProperties } from "@/features/households/api";
import { can, hasFeature } from "@/features/households/labels";

export const metadata: Metadata = { title: "Overview" };

/** M3 household dashboard: staff, tasks and properties at a glance; plan status; Lite upgrade and camp link. */
export default function HouseholdOverviewPage({ params }: { params: Promise<{ household: string }> }) {
  return (
    <HouseholdGate params={params} title="Overview">
      {async ({ household, base }) => {
        const withPay = can(household, "payroll.view") && hasFeature(household, "hc.payroll");
        const [staff, tasks, properties, pay] = await Promise.all([getHouseholdStaff(household.id), getHouseholdTasks(household.id), getProperties(household.id), withPay ? getMonthlyPayroll(household.id) : null]);
        const failed = !staff.ok ? staff.problem : !tasks.ok ? tasks.problem : !properties.ok ? properties.problem : null;
        if (failed || !staff.ok || !tasks.ok || !properties.ok) return <HouseholdProblem base={base} problem={failed!} title={household.name} household={household} />;
        return <HouseholdOverview household={household} staff={staff.data} tasks={tasks.data} properties={properties.data} payroll={pay?.ok ? pay.data : null} />;
      }}
    </HouseholdGate>
  );
}
