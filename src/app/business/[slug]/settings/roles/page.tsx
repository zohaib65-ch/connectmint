import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getRoles } from "@/features/businesses/api";
import { SettingsNav } from "@/features/businesses/components/BusinessBits";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { RolesSettings } from "@/features/businesses/components/SettingsScreens";
import { STAFF_ANY } from "@/features/businesses/labels";

export const metadata: Metadata = { title: "Roles and permissions" };

/** What each role can do. Everyone on staff can read it; editing needs Business Enterprise and "manage roles". */
export default function BusinessRolesPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="Roles and permissions" anyOf={["roles.manage", ...STAFF_ANY]}>
      {async ({ business, base }) => {
        const roles = await getRoles(business.id);
        if (!roles.ok) return <BusinessProblem base={base} problem={roles.problem} title="Roles and permissions" business={business} />;
        return (
          <div>
            <PageHeader title="Settings" description="The seven roles and exactly what each one can see and do." />
            <SettingsNav business={business} active="roles" />
            <RolesSettings business={business} roles={roles.data} upgradeHref={`${base}/settings/billing`} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
