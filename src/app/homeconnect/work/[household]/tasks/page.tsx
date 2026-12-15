import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { getStaffTasks } from "@/features/home-connect/api";
import { StaffTasks } from "@/features/home-connect/components/StaffScreens";
import { StaffWorkGate, WorkProblem } from "@/features/households/components/StaffWork";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "My tasks" };

/** Tasks assigned to me in this household: today, upcoming and done. Start and Complete. */
export default function StaffWorkTasksPage({ params, searchParams }: { params: Promise<{ household: string }>; searchParams: Promise<{ view?: string }> }) {
  return (
    <StaffWorkGate params={params} title="My tasks">
      {async (ctx) => {
        const sp = await searchParams;
        const view = sp.view === "upcoming" || sp.view === "done" ? sp.view : "today";
        const crumbs = [{ label: "Today", href: ctx.base }, { label: "Tasks" }];
        const r = await getStaffTasks(ctx.scope, ctx.workplace.householdId, view);
        if (!r.ok) return <WorkProblem problem={r.problem} title="My tasks" base={ctx.base} breadcrumbs={crumbs} />;
        const t = `${ctx.base}/tasks`;
        return (
          <>
            <PageHeader title="My tasks" description={ctx.workplace.name} breadcrumbs={crumbs} />
            <NavTabs
              label="Task views"
              active={view}
              scroll
              className="mb-4"
              tabs={[
                { id: "today", label: "Today", href: t },
                { id: "upcoming", label: "Upcoming", href: `${t}?view=upcoming` },
                { id: "done", label: "Done", href: `${t}?view=done` },
              ]}
            />
            <StaffTasks ctx={ctx.ui} items={r.data} view={view} today={localDateInZone(new Date(), ctx.workplace.timeZone)} />
          </>
        );
      }}
    </StaffWorkGate>
  );
}
