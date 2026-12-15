import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getStaffHome } from "@/features/home-connect/api";
import { StaffHome } from "@/features/home-connect/components/StaffScreens";
import { fmtDate, jobRoleLabel } from "@/features/home-connect/labels";
import { getStaffSelfProfile } from "@/features/households/api";
import { StaffWorkGate, WorkProblem } from "@/features/households/components/StaffWork";
import type { Employer } from "@/lib/api/domains/home-connect/types";

export const metadata: Metadata = { title: "Today" };

/** Today: check in and out, My Checklist, today's tasks, shopping, messages and recent recognition. */
export default function StaffTodayPage({ params }: { params: Promise<{ household: string }> }) {
  return (
    <StaffWorkGate params={params} title="Today">
      {async (ctx) => {
        const w = ctx.workplace;
        const [r, p] = await Promise.all([getStaffHome(ctx.scope, w.householdId), getStaffSelfProfile(w.householdId)]);
        if (!r.ok) return <WorkProblem problem={r.problem} title="Today" base={ctx.base} />;
        const employer: Employer = {
          householdId: w.householdId,
          houseNumber: w.name,
          adults: p.ok ? p.data.employers.slice(0, 3).map((e) => ({ id: e.personId, name: e.name })) : [],
          employment: { jobRole: w.jobRole, jobTitle: w.jobTitle, status: "active", permissions: r.data.workspace.permissions },
        };
        return (
          <>
            <PageHeader title="Today" description={`${w.jobTitle ?? jobRoleLabel[w.jobRole]} for ${w.name} · ${fmtDate(r.data.workspace.date, "long")}`} />
            <StaffHome ctx={ctx.ui} employer={employer} ws={r.data.workspace} recognition={r.data.recognition} />
          </>
        );
      }}
    </StaffWorkGate>
  );
}
