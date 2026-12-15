import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getStaffSelfMessages } from "@/features/households/api";
import { StaffWorkGate, WorkProblem } from "@/features/households/components/StaffWork";
import { StaffMessagesScreen } from "@/features/households/components/StaffWorkScreens";

export const metadata: Metadata = { title: "Messages" };

/** Messages with my employer: only family members whose role includes "Message staff" receive them. */
export default function StaffWorkMessagesPage({ params }: { params: Promise<{ household: string }> }) {
  return (
    <StaffWorkGate params={params} title="Messages">
      {async (ctx) => {
        const r = await getStaffSelfMessages(ctx.workplace.householdId);
        if (!r.ok) return <WorkProblem problem={r.problem} title="Messages" base={ctx.base} />;
        return (
          <>
            <PageHeader title="Messages" description={`With ${ctx.workplace.name}. Each household you work for has its own messages.`} />
            <StaffMessagesScreen householdId={ctx.workplace.householdId} householdName={ctx.workplace.name} thread={r.data} />
          </>
        );
      }}
    </StaffWorkGate>
  );
}
