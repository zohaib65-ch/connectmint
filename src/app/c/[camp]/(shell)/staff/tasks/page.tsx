import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { getStaffTasks } from "@/features/home-connect/api";
import { hcProblem, StaffGate, staffUi } from "@/features/home-connect/components/HcGate";
import { EmployerSwitcher, StaffNav, staffHref } from "@/features/home-connect/components/HcNav";
import { StaffTasks } from "@/features/home-connect/components/StaffScreens";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "My tasks" };

/** STF-05 Staff tasks: today, upcoming and done. */
export default async function StaffTasksPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<{ household?: string; view?: string }> }) {
  const sp = await searchParams;
  const view = sp.view === "upcoming" || sp.view === "done" ? sp.view : "today";
  return (
    <StaffGate params={params} household={sp.household} title="My tasks">
      {async (ctx) => {
        const crumbs = [{ label: "My work", href: ctx.staffBase }, { label: "Tasks" }];
        const r = await getStaffTasks(ctx.campId, ctx.employer.householdId, view);
        if (!r.ok) return hcProblem(ctx, r.problem, "My tasks", { breadcrumbs: crumbs, errorTitle: "We couldn’t load your tasks" });
        return (
          <>
            <PageHeader title="My tasks" description={`House ${ctx.employer.houseNumber}`} breadcrumbs={crumbs} />
            <EmployerSwitcher ctx={ctx} path="/tasks" />
            <StaffNav ctx={ctx} active="tasks" />
            <NavTabs
              label="Task views"
              active={view}
              scroll
              className="mb-4"
              tabs={[
                { id: "today", label: "Today", href: staffHref(ctx, "/tasks") },
                { id: "upcoming", label: "Upcoming", href: staffHref(ctx, "/tasks", "view=upcoming") },
                { id: "done", label: "Done", href: staffHref(ctx, "/tasks", "view=done") },
              ]}
            />
            <StaffTasks ctx={staffUi(ctx)} items={r.data} view={view} today={localDateInZone(new Date(), ctx.timeZone)} />
          </>
        );
      }}
    </StaffGate>
  );
}
