import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getHcTask, getStaffTaskDetail } from "@/features/home-connect/api";
import { HcGate, hcProblem, StaffGate } from "@/features/home-connect/components/HcGate";
import { TaskDetailScreen } from "@/features/home-connect/components/TaskDetailScreen";
import { can } from "@/lib/permissions/access";
import { resolveCamp } from "@/lib/tenant/resolve";

export const metadata: Metadata = { title: "Task" };

type Props = { params: Promise<{ camp: string; taskId: string }>; searchParams: Promise<{ occurrence?: string }> };

/** HCL-05 Task detail: household adults, or the staff member it's assigned to (other ids get the neutral denial). */
export default async function TaskPage({ params, searchParams }: Props) {
  const [{ camp, taskId }, { occurrence }] = await Promise.all([params, searchParams]);
  const res = await resolveCamp(camp);
  const isStaff = res.ok && !res.ctx.access.permissions.some((p) => p.key === "household.manage") && can(res.ctx.access, "staff.workspace");

  if (isStaff)
    return (
      <StaffGate params={params} title="Task">
        {async (ctx) => {
          const crumbs = [{ label: "My work", href: ctx.staffBase }, { label: "Tasks", href: `${ctx.staffBase}/tasks` }, { label: "Task" }];
          const r = await getStaffTaskDetail(ctx.campId, taskId, occurrence);
          if (!r.ok) return hcProblem(ctx, r.problem, "Task", { breadcrumbs: crumbs, errorTitle: "We couldn’t load this task", backHref: `${ctx.staffBase}/tasks`, backLabel: "Go to my tasks" });
          return (
            <>
              <PageHeader title={r.data.task.title} description={`House ${r.data.household.houseNumber}`} breadcrumbs={crumbs} />
              <TaskDetailScreen ctx={{ campId: ctx.campId, detailBase: `${ctx.base}/home-connect/tasks`, timeZone: ctx.timeZone, householdIds: ctx.active.map((e) => e.householdId), today: r.data.occurrence.dueDate }} detail={r.data} />
            </>
          );
        }}
      </StaffGate>
    );

  return (
    <HcGate params={params} title="Task">
      {async (ctx) => {
        const r = await getHcTask(ctx.campId, taskId, occurrence);
        const crumbs = [{ label: "My household", href: ctx.hcBase }, { label: "Tasks", href: `${ctx.hcBase}/tasks` }, { label: r.ok ? r.data.detail.task.title : "Task" }];
        if (!r.ok) return hcProblem(ctx, r.problem, "Task", { breadcrumbs: crumbs, errorTitle: "We couldn’t load this task", backHref: `${ctx.hcBase}/tasks`, backLabel: "Go to Tasks" });
        return (
          <>
            <PageHeader title={r.data.detail.task.title} breadcrumbs={crumbs} />
            <TaskDetailScreen
              ctx={{ campId: ctx.campId, detailBase: `${ctx.hcBase}/tasks`, timeZone: ctx.timeZone, householdIds: [ctx.householdId], today: ctx.summary.date }}
              detail={r.data.detail}
              people={r.data.people}
              templates={r.data.templates}
            />
          </>
        );
      }}
    </HcGate>
  );
}
