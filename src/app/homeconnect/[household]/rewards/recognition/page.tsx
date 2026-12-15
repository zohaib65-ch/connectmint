import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { getHcRecognition } from "@/features/home-connect/api";
import { RecognitionScreen } from "@/features/home-connect/components/HouseScreens";
import { FullHcGate } from "@/features/households/components/FullHcGate";
import { HouseholdProblem } from "@/features/households/components/HouseholdGate";
import { rewardsTabs } from "@/features/households/ops-tabs";

export const metadata: Metadata = { title: "Recognition" };

/** Recognition history: the shared HomeConnect Recognition screen (rewards add to it too). `?staff=` filters. */
export default function HouseholdRecognitionPage({ params, searchParams }: { params: Promise<{ household: string }>; searchParams: Promise<{ staff?: string; give?: string }> }) {
  return (
    <FullHcGate params={params} title="Rewards" permission="staff.manage">
      {async (ctx) => {
        const sp = await searchParams;
        const r = await getHcRecognition(ctx.scope, sp.staff || undefined);
        if (!r.ok) return <HouseholdProblem base={ctx.base} problem={r.problem} title="Rewards" household={ctx.household} />;
        return (
          <>
            <PageHeader title="Rewards" description="Every thank-you and reward your staff have received. They see these in their workspace." />
            <div className="grid gap-4">
              <NavTabs label="Rewards" tabs={rewardsTabs(ctx.base)} active="recognition" />
              <RecognitionScreen ctx={{ campId: ctx.scope }} items={r.data.items} people={r.data.people} staffId={sp.staff || undefined} give={sp.give === "1"} />
            </div>
          </>
        );
      }}
    </FullHcGate>
  );
}
