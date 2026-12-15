import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getStaffTaskDetail } from "@/features/home-connect/api";
import { TaskDetailScreen } from "@/features/home-connect/components/TaskDetailScreen";
import { StaffWorkGate, WorkProblem } from "@/features/households/components/StaffWork";

export const metadata: Metadata = { title: "Task" };

/** A task assigned to me: steps, Start and Complete. Anyone else's task answers 404. */
export default function StaffWorkTaskPage({ params, searchParams }: { params: Promise<{ household: string; taskId: string }>; searchParams: Promise<{ occurrence?: string }> }) {
  return (
    <StaffWorkGate params={params} title="Task">
      {async (ctx) => {
        const [{ taskId }, { occurrence }] = await Promise.all([params, searchParams]);
        const crumbs = [{ label: "Today", href: ctx.base }, { label: "Tasks", href: `${ctx.base}/tasks` }, { label: "Task" }];
        const r = await getStaffTaskDetail(ctx.scope, taskId, occurrence);
        if (!r.ok) return <WorkProblem problem={r.problem} title="Task" base={`${ctx.base}/tasks`} breadcrumbs={crumbs} />;
        return (
          <>
            <PageHeader title={r.data.task.title} description={ctx.workplace.name} breadcrumbs={crumbs} />
            <TaskDetailScreen ctx={{ campId: ctx.scope, detailBase: `${ctx.base}/tasks`, timeZone: ctx.workplace.timeZone, householdIds: [ctx.workplace.householdId], today: r.data.occurrence.dueDate }} detail={r.data} />
          </>
        );
      }}
    </StaffWorkGate>
  );
}
