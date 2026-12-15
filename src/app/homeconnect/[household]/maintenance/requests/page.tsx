import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { getHcHouseRequests } from "@/features/home-connect/api";
import { HouseRequestsScreen } from "@/features/home-connect/components/HouseScreens";
import { FullHcGate } from "@/features/households/components/FullHcGate";
import { HouseholdProblem } from "@/features/households/components/HouseholdGate";
import type { HouseRequestStatus } from "@/lib/api/domains/home-connect/types";
import { maintenanceTabs } from "@/features/households/ops-tabs";

export const metadata: Metadata = { title: "Repair requests" };

const STATUSES: (HouseRequestStatus | "all")[] = ["open", "in_progress", "done", "all"];

/** Repair requests staff and family report: the shared HomeConnect house-repairs screen, for a standalone household. */
export default function HouseholdRepairRequestsPage({ params, searchParams }: { params: Promise<{ household: string }>; searchParams: Promise<{ status?: string }> }) {
  return (
    <FullHcGate params={params} title="Maintenance" permission="maintenance.view">
      {async (ctx) => {
        const sp = await searchParams;
        const status = STATUSES.includes(sp.status as HouseRequestStatus) ? (sp.status as HouseRequestStatus | "all") : "open";
        const r = await getHcHouseRequests(ctx.scope, status);
        if (!r.ok) return <HouseholdProblem base={ctx.base} problem={r.problem} title="Maintenance" household={ctx.household} />;
        return (
          <>
            <PageHeader title="Maintenance" description="Repairs your staff and family have reported. Log the cost under History when a job is paid." />
            <div className="grid gap-4">
              <NavTabs label="Maintenance" tabs={maintenanceTabs(ctx.base)} active="requests" />
              <HouseRequestsScreen ctx={{ campId: ctx.scope, householdId: ctx.household.id }} status={status} items={r.data.items} people={r.data.people} />
            </div>
          </>
        );
      }}
    </FullHcGate>
  );
}
