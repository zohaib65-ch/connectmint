import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getHouseholdStaff, getHouseholdTasks, getProperties } from "@/features/households/api";
import { HouseholdGate, HouseholdProblem } from "@/features/households/components/HouseholdGate";
import { PropertiesScreen } from "@/features/households/components/PropertyScreens";

export const metadata: Metadata = { title: "Properties" };

/** M3 multiple properties: switch with `?property=`, staff and tasks per property; adding a second one is plan-gated. */
export default function HouseholdPropertiesPage({ params, searchParams }: { params: Promise<{ household: string }>; searchParams: Promise<{ property?: string }> }) {
  return (
    <HouseholdGate params={params} title="Properties">
      {async ({ household, base }) => {
        const [sp, properties, staff, tasks] = await Promise.all([searchParams, getProperties(household.id), getHouseholdStaff(household.id), getHouseholdTasks(household.id)]);
        const failed = !properties.ok ? properties.problem : !staff.ok ? staff.problem : !tasks.ok ? tasks.problem : null;
        if (failed || !properties.ok || !staff.ok || !tasks.ok) return <HouseholdProblem base={base} problem={failed!} title="Properties" household={household} />;
        return (
          <>
            <PageHeader title="Properties" description="Your homes, with the staff and tasks at each one." />
            <PropertiesScreen household={household} properties={properties.data} staff={staff.data} tasks={tasks.data} selected={sp.property} />
          </>
        );
      }}
    </HouseholdGate>
  );
}
