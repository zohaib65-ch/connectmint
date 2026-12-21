import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getClients, getLeave, getMembers, getShifts } from "@/features/businesses/api";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { TeamScreen, type TeamTab } from "@/features/businesses/components/TeamScreens";
import { can, moduleOn } from "@/features/businesses/labels";

export const metadata: Metadata = { title: "Team" };

const TABS: TeamTab[] = ["people", "leave", "shifts"];

/** Employees: people with roles and locations, leave requests and shifts. `?invite=1` opens the invite dialog. */
export default function BusinessTeamPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ tab?: string; invite?: string }> }) {
  return (
    <BusinessGate params={params} title="Team" permission="team.view">
      {async ({ business, base, location }) => {
        const sp = await searchParams;
        const tab = TABS.includes(sp.tab as TeamTab) ? (sp.tab as TeamTab) : "people";
        const withShifts = moduleOn(business, "scheduling") && can(business, "schedule.view");
        const [members, leave, shifts, clients] = await Promise.all([
          getMembers(business.id, location),
          getLeave(business.id, location),
          withShifts ? getShifts(business.id, location) : Promise.resolve(null),
          can(business, "members.manage") && can(business, "clients.view") && business.features.includes("clients") ? getClients(business.id, null) : Promise.resolve(null),
        ]);
        if (!members.ok) return <BusinessProblem base={base} problem={members.problem} title="Team" business={business} />;
        return (
          <div className="space-y-6">
            <PageHeader title="Team" description={`Everyone in ${business.name}, their roles and where they work.`} />
            <TeamScreen
              business={business}
              tab={tab}
              members={members.data}
              leave={leave.ok ? leave.data : null}
              shifts={shifts && shifts.ok ? shifts.data : null}
              clients={clients && clients.ok ? clients.data : []}
              inviting={sp.invite === "1"}
            />
          </div>
        );
      }}
    </BusinessGate>
  );
}
