import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getHcHouseRequests } from "@/features/home-connect/api";
import { HcGate, hcProblem } from "@/features/home-connect/components/HcGate";
import { HcNav } from "@/features/home-connect/components/HcNav";
import { HouseRequestsScreen } from "@/features/home-connect/components/HouseScreens";
import type { HouseRequestStatus } from "@/lib/api/domains/home-connect/types";

export const metadata: Metadata = { title: "House repairs" };

const STATUSES = ["open", "in_progress", "done", "all"] as const;

/** Basic household maintenance requests, private to the household. */
export default async function HouseRepairsPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<{ status?: string }> }) {
  const { status: s } = await searchParams;
  const status = STATUSES.includes(s as (typeof STATUSES)[number]) ? (s as HouseRequestStatus | "all") : "open";
  return (
    <HcGate params={params} title="House repairs">
      {async (ctx) => {
        const crumbs = [{ label: "My household", href: ctx.hcBase }, { label: "House repairs" }];
        const r = await getHcHouseRequests(ctx.campId, status);
        if (!r.ok) return hcProblem(ctx, r.problem, "House repairs", { breadcrumbs: crumbs, errorTitle: "We couldn’t load house repairs" });
        return (
          <>
            <PageHeader title="House repairs" description="Things to fix at home, kept inside your household." breadcrumbs={crumbs} />
            <HcNav ctx={ctx} active="repairs" />
            <HouseRequestsScreen ctx={{ campId: ctx.campId, householdId: ctx.householdId }} status={status} items={r.data.items} people={r.data.people} />
          </>
        );
      }}
    </HcGate>
  );
}
