import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getStaffHome } from "@/features/home-connect/api";
import { hcProblem, StaffGate, staffUi } from "@/features/home-connect/components/HcGate";
import { EmployerSwitcher, StaffNav } from "@/features/home-connect/components/HcNav";
import { StaffHome } from "@/features/home-connect/components/StaffScreens";
import { jobRoleLabel } from "@/features/home-connect/labels";

export const metadata: Metadata = { title: "My work" };

/** STF-01 Staff workspace: check in and out, My Checklist, today's tasks, shopping and messages. */
export default async function StaffPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<{ household?: string }> }) {
  const { household } = await searchParams;
  return (
    <StaffGate params={params} household={household} title="My work">
      {async (ctx) => {
        const r = await getStaffHome(ctx.campId, ctx.employer.householdId);
        if (!r.ok) return hcProblem(ctx, r.problem, "My work", { errorTitle: "We couldn’t load your workspace" });
        const e = ctx.employer.employment;
        return (
          <>
            <PageHeader title="My work" description={`${e.jobTitle ?? jobRoleLabel[e.jobRole]} for House ${ctx.employer.houseNumber}`} />
            <EmployerSwitcher ctx={ctx} path="" />
            <StaffNav ctx={ctx} active="today" />
            <StaffHome ctx={staffUi(ctx)} employer={ctx.employer} ws={r.data.workspace} recognition={r.data.recognition} />
          </>
        );
      }}
    </StaffGate>
  );
}
