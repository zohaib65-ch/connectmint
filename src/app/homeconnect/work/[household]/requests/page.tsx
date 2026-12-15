import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { getStaffLeave } from "@/features/home-connect/api";
import { StaffLeaveScreen } from "@/features/home-connect/components/StaffScreens";
import { StaffWorkGate, WorkProblem } from "@/features/households/components/StaffWork";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Requests" };

/** Requests: leave (ask, follow, cancel). Approved leave updates my tasks by each task's leave rule. */
export default function StaffWorkRequestsPage({ params }: { params: Promise<{ household: string }> }) {
  return (
    <StaffWorkGate params={params} title="Requests">
      {async (ctx) => {
        const r = await getStaffLeave(ctx.scope, ctx.workplace.householdId);
        if (!r.ok) return <WorkProblem problem={r.problem} title="Requests" base={ctx.base} />;
        return (
          <>
            <PageHeader title="Requests" description={`Leave and grocery requests to ${ctx.workplace.name}.`} />
            <NavTabs
              label="Requests"
              active="leave"
              className="mb-4"
              tabs={[
                { id: "leave", label: "Leave", href: `${ctx.base}/requests` },
                { id: "groceries", label: "Groceries", href: `${ctx.base}/groceries` },
              ]}
            />
            <StaffLeaveScreen ctx={ctx.ui} householdId={ctx.workplace.householdId} houseNumber={ctx.workplace.name} items={r.data} today={localDateInZone(new Date(), ctx.workplace.timeZone)} />
          </>
        );
      }}
    </StaffWorkGate>
  );
}
