import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getHcPeople } from "@/features/home-connect/api";
import { HcGate, hcProblem } from "@/features/home-connect/components/HcGate";
import { HcNav } from "@/features/home-connect/components/HcNav";
import { PeopleList } from "@/features/home-connect/components/PeopleScreens";

export const metadata: Metadata = { title: "Household people" };

/** Household adults and staff, linking to HCL-02 profiles. */
export default function PeoplePage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <HcGate params={params} title="People">
      {async (ctx) => {
        const crumbs = [{ label: "My household", href: ctx.hcBase }, { label: "People" }];
        const r = await getHcPeople(ctx.campId);
        if (!r.ok) return hcProblem(ctx, r.problem, "People", { breadcrumbs: crumbs, errorTitle: "We couldn’t load your household’s people" });
        return (
          <>
            <PageHeader title="People" description="The adults in your household and the staff who work for you." breadcrumbs={crumbs} />
            <HcNav ctx={ctx} active="people" />
            <PeopleList ctx={{ campId: ctx.campId, hcBase: ctx.hcBase, base: ctx.base, timeZone: ctx.timeZone, currency: ctx.currency, manager: ctx.manager, today: ctx.summary.date }} people={r.data} />
          </>
        );
      }}
    </HcGate>
  );
}
