import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getHouseholdStaff, getProperties } from "@/features/households/api";
import { HouseholdGate, HouseholdProblem } from "@/features/households/components/HouseholdGate";
import { StaffList } from "@/features/households/components/StaffManagement";

export const metadata: Metadata = { title: "Staff" };

type SP = Promise<{ status?: string; property?: string }>;
const STATUSES = ["invited", "active", "on_leave", "ended"];

/** M3 staff list: every staff member across the household's properties, filters in the URL. */
export default function HouseholdStaffPage({ params, searchParams }: { params: Promise<{ household: string }>; searchParams: SP }) {
  return (
    <HouseholdGate params={params} title="Staff">
      {async ({ household, base }) => {
        const [sp, staff, properties] = await Promise.all([searchParams, getHouseholdStaff(household.id), getProperties(household.id)]);
        if (!staff.ok) return <HouseholdProblem base={base} problem={staff.problem} title="Staff" household={household} />;
        if (!properties.ok) return <HouseholdProblem base={base} problem={properties.problem} title="Staff" household={household} />;
        const query = {
          status: sp.status && STATUSES.includes(sp.status) ? sp.status : undefined,
          property: sp.property && properties.data.some((p) => p.id === sp.property) ? sp.property : undefined,
        };
        return (
          <>
            <PageHeader title="Staff" description={`Everyone who works for ${household.name}: roles, schedules, documents and messages.`} />
            <StaffList household={household} staff={staff.data} properties={properties.data} query={query} />
          </>
        );
      }}
    </HouseholdGate>
  );
}
