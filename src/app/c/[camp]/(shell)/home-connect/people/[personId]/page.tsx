import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getHcPerson } from "@/features/home-connect/api";
import { HcGate, hcProblem } from "@/features/home-connect/components/HcGate";
import { PersonProfileScreen } from "@/features/home-connect/components/PeopleScreens";

export const metadata: Metadata = { title: "Profile" };

/** HCL-02 Household member or staff profile. Another household's id gets the neutral not-found denial. */
export default async function PersonPage({ params }: { params: Promise<{ camp: string; personId: string }> }) {
  const { personId } = await params;
  return (
    <HcGate params={params} title="Profile">
      {async (ctx) => {
        const r = await getHcPerson(ctx.campId, personId);
        const crumbs = [{ label: "My household", href: ctx.hcBase }, { label: "People", href: `${ctx.hcBase}/people` }, { label: r.ok ? r.data.profile.person.name : "Profile" }];
        if (!r.ok) return hcProblem(ctx, r.problem, "Profile", { breadcrumbs: crumbs, errorTitle: "We couldn’t load this profile", backHref: `${ctx.hcBase}/people`, backLabel: "Go to People" });
        return (
          <>
            <PageHeader title={r.data.profile.person.name} breadcrumbs={crumbs} />
            <PersonProfileScreen ctx={{ campId: ctx.campId, hcBase: ctx.hcBase, base: ctx.base, timeZone: ctx.timeZone, currency: ctx.currency, manager: ctx.manager, today: ctx.summary.date }} profile={r.data.profile} history={r.data.history} />
          </>
        );
      }}
    </HcGate>
  );
}
