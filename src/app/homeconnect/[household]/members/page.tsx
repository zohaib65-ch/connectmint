import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getHouseholdMembers, getRolePermissions } from "@/features/households/api";
import { FamilyMembers, RoleMatrix } from "@/features/households/components/FamilyManagement";
import { HouseholdGate, HouseholdPlanGate, HouseholdProblem } from "@/features/households/components/HouseholdGate";
import { hasFeature } from "@/features/households/labels";

export const metadata: Metadata = { title: "Family" };

/** M3 family roles: members and role badges; owners edit roles and each role's permissions. */
export default function HouseholdMembersPage({ params }: { params: Promise<{ household: string }> }) {
  return (
    <HouseholdGate params={params} title="Family">
      {async ({ household, base }) => {
        const [members, roles] = await Promise.all([getHouseholdMembers(household.id), getRolePermissions(household.id)]);
        if (!members.ok) return <HouseholdProblem base={base} problem={members.problem} title="Family" household={household} />;
        return (
          <div className="space-y-6">
            <PageHeader title="Family" description={`The people in ${household.name} and what each role can do.`} />
            <FamilyMembers household={household} members={members.data} />
            {!hasFeature(household, "hc.roles") ? (
              <HouseholdPlanGate household={household} feature="hc.roles" />
            ) : roles.ok ? (
              <RoleMatrix household={household} roles={roles.data} />
            ) : (
              <HouseholdProblem base={base} problem={roles.problem} title="Roles" household={household} header={false} />
            )}
          </div>
        );
      }}
    </HouseholdGate>
  );
}
