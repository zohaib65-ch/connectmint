import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getHcTask } from "@/features/home-connect/api";
import { TaskDetailScreen } from "@/features/home-connect/components/TaskDetailScreen";
import { FullHcGate } from "@/features/households/components/FullHcGate";
import { HouseholdProblem } from "@/features/households/components/HouseholdGate";

export const metadata: Metadata = { title: "Task" };

type Props = { params: Promise<{ household: string; taskId: string }>; searchParams: Promise<{ occurrence?: string }> };

/** One task: this occurrence's timeline and actions, the series, earlier and later dates. */
export default function HouseholdTaskPage({ params, searchParams }: Props) {
  return (
    <FullHcGate params={params} title="Task">
      {async (ctx) => {
        const [{ taskId }, { occurrence }] = await Promise.all([params, searchParams]);
        const r = await getHcTask(ctx.scope, taskId, occurrence);
        const crumbs = [{ label: "Tasks", href: `${ctx.base}/tasks` }, { label: r.ok ? r.data.detail.task.title : "Task" }];
        if (!r.ok) return <HouseholdProblem base={`${ctx.base}/tasks`} problem={r.problem} title="Task" breadcrumbs={crumbs} household={ctx.household} />;
        const property = ctx.properties.find((p) => p.id === r.data.detail.task.propertyId);
        return (
          <>
            <PageHeader title={r.data.detail.task.title} description={property ? property.name : undefined} breadcrumbs={crumbs} />
            <TaskDetailScreen
              ctx={{ campId: ctx.scope, detailBase: `${ctx.base}/tasks`, timeZone: ctx.hc.timeZone, householdIds: [ctx.household.id], today: ctx.hc.today }}
              detail={r.data.detail}
              people={r.data.people}
              templates={r.data.templates}
              properties={ctx.properties}
            />
          </>
        );
      }}
    </FullHcGate>
  );
}
