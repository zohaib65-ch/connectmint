import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getAssistant } from "@/features/households/api";
import { AssistantScreen } from "@/features/households/components/Assistant";
import { HouseholdGate, HouseholdProblem } from "@/features/households/components/HouseholdGate";

export const metadata: Metadata = { title: "Household Assistant" };

/** M3 Batch 3 Household Assistant (hc.ai): suggests checklists, reminders and shopping; a person confirms each one. */
export default function HouseholdAssistantPage({ params }: { params: Promise<{ household: string }> }) {
  return (
    <HouseholdGate params={params} title="Household Assistant" permission="assistant.use" feature="hc.ai">
      {async ({ household, base }) => {
        const r = await getAssistant(household.id);
        if (!r.ok) return <HouseholdProblem base={base} problem={r.problem} title="Household Assistant" household={household} />;
        return (
          <>
            <PageHeader title="Household Assistant" description="Plans from your tasks, staff schedules, pantry and maintenance. You confirm everything it suggests." />
            <AssistantScreen ctx={{ householdId: household.id, name: household.name }} context={r.data} />
          </>
        );
      }}
    </HouseholdGate>
  );
}
