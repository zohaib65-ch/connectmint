import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getHcTasks, getHcTemplates, type TaskQuery } from "@/features/home-connect/api";
import { HcGate, hcProblem } from "@/features/home-connect/components/HcGate";
import { HcNav } from "@/features/home-connect/components/HcNav";
import { TasksScreen } from "@/features/home-connect/components/TasksScreen";

export const metadata: Metadata = { title: "Household tasks" };

const VIEWS: TaskQuery["view"][] = ["today", "upcoming", "awaiting_verification", "series", "archived"];
type Search = { view?: string; assignee?: string; recurrence?: string; page?: string };

/** HCL-04 Tasks. */
export default async function TasksPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const q: TaskQuery = {
    view: VIEWS.includes(sp.view as TaskQuery["view"]) ? (sp.view as TaskQuery["view"]) : "today",
    assigneeId: sp.assignee || undefined,
    recurrence: sp.recurrence || undefined,
    page: Math.max(1, Number(sp.page) || 1),
  };
  return (
    <HcGate params={params} title="Tasks">
      {async (ctx) => {
        const crumbs = [{ label: "My household", href: ctx.hcBase }, { label: "Tasks" }];
        const [r, t] = await Promise.all([getHcTasks(ctx.campId, q), getHcTemplates(ctx.campId)]);
        if (!r.ok) return hcProblem(ctx, r.problem, "Tasks", { breadcrumbs: crumbs, errorTitle: "We couldn’t load tasks" });
        return (
          <>
            <PageHeader title="Tasks" description="Assign, track and check your household’s tasks. Staff on leave are flagged for reassigning." breadcrumbs={crumbs} />
            <HcNav ctx={ctx} active="tasks" />
            <TasksScreen
              ctx={{ campId: ctx.campId, hcBase: ctx.hcBase, timeZone: ctx.timeZone, householdId: ctx.householdId, manager: ctx.manager, today: ctx.summary.date }}
              view={q.view}
              filters={{ assigneeId: q.assigneeId, recurrence: q.recurrence }}
              people={r.data.people}
              templates={t.ok ? t.data : []}
              occurrences={r.data.occurrences}
              series={r.data.series}
            />
          </>
        );
      }}
    </HcGate>
  );
}
