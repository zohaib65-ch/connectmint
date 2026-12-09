import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getStaffLeave } from "@/features/home-connect/api";
import { hcProblem, StaffGate, staffUi } from "@/features/home-connect/components/HcGate";
import { EmployerSwitcher, StaffNav } from "@/features/home-connect/components/HcNav";
import { StaffLeaveScreen } from "@/features/home-connect/components/StaffScreens";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Leave" };

/** STF-04 Leave requests: submit, see decisions, cancel a pending or future request. */
export default async function StaffLeavePage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<{ household?: string }> }) {
  const { household } = await searchParams;
  return (
    <StaffGate params={params} household={household} title="Leave">
      {async (ctx) => {
        const crumbs = [{ label: "My work", href: ctx.staffBase }, { label: "Leave" }];
        const r = await getStaffLeave(ctx.campId, ctx.employer.householdId);
        if (!r.ok) return hcProblem(ctx, r.problem, "Leave", { breadcrumbs: crumbs, errorTitle: "We couldn’t load your leave" });
        return (
          <>
            <PageHeader title="Leave" description={`Requests to House ${ctx.employer.houseNumber}. Approved leave updates your tasks.`} breadcrumbs={crumbs} />
            <EmployerSwitcher ctx={ctx} path="/leave" />
            <StaffNav ctx={ctx} active="leave" />
            <StaffLeaveScreen ctx={staffUi(ctx)} householdId={ctx.employer.householdId} houseNumber={ctx.employer.houseNumber} items={r.data} today={localDateInZone(new Date(), ctx.timeZone)} />
          </>
        );
      }}
    </StaffGate>
  );
}
