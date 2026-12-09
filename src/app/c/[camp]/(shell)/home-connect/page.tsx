import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getHcTemplates } from "@/features/home-connect/api";
import { HcGate } from "@/features/home-connect/components/HcGate";
import { HcNav } from "@/features/home-connect/components/HcNav";
import { HouseholdDashboard } from "@/features/home-connect/components/HouseholdDashboard";
import { fmtDate } from "@/features/home-connect/labels";

export const metadata: Metadata = { title: "My household" };

/** HCL-01 Household dashboard. Private to the household's adults. */
export default function HomeConnectPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <HcGate params={params} title="My household">
      {async (ctx) => {
        const t = await getHcTemplates(ctx.campId);
        const s = ctx.summary;
        return (
          <>
            <PageHeader title="My household" description={`House ${s.household.houseNumber} · ${fmtDate(s.date, "long")}. Only adults in your household can see this.`} />
            <HcNav ctx={ctx} active="overview" />
            <HouseholdDashboard
              ctx={{ campId: ctx.campId, hcBase: ctx.hcBase, base: ctx.base, timeZone: ctx.timeZone, householdId: ctx.householdId, manager: ctx.manager, isAdmin: ctx.isAdmin }}
              summary={s}
              templates={t.ok ? t.data : []}
            />
          </>
        );
      }}
    </HcGate>
  );
}
