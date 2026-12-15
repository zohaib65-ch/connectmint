import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getHcTasks, getHcTemplates, type TaskQuery } from "@/features/home-connect/api";
import { TasksScreen } from "@/features/home-connect/components/TasksScreen";
import { FullHcGate } from "@/features/households/components/FullHcGate";
import { HouseholdProblem } from "@/features/households/components/HouseholdGate";

export const metadata: Metadata = { title: "Tasks" };

const VIEWS: TaskQuery["view"][] = ["today", "upcoming", "awaiting_verification", "series", "archived"];
type Search = { view?: string; assignee?: string; recurrence?: string; property?: string; page?: string; new?: string };

/**
 * M3 Batch 2 tasks: the shared HomeConnect task flow (create → assign → recurrence → notify → start → complete →
 * verify → archive or repeat) for a standalone household, with a property on every task.
 */
export default function HouseholdTasksPage({ params, searchParams }: { params: Promise<{ household: string }>; searchParams: Promise<Search> }) {
  return (
    <FullHcGate params={params} title="Tasks">
      {async (ctx) => {
        const sp = await searchParams;
        const q: TaskQuery = {
          view: VIEWS.includes(sp.view as TaskQuery["view"]) ? (sp.view as TaskQuery["view"]) : "today",
          assigneeId: sp.assignee || undefined,
          recurrence: sp.recurrence || undefined,
          propertyId: ctx.properties.some((p) => p.id === sp.property) ? sp.property : undefined,
          page: Math.max(1, Number(sp.page) || 1),
        };
        const [r, t] = await Promise.all([getHcTasks(ctx.scope, q), getHcTemplates(ctx.scope)]);
        if (!r.ok) return <HouseholdProblem base={ctx.base} problem={r.problem} title="Tasks" household={ctx.household} />;
        return (
          <>
            <PageHeader title="Tasks" description="Assign, schedule and check your household’s work across your properties. Staff on leave are skipped or reassigned by each task’s leave rule." />
            <TasksScreen ctx={ctx.hc} view={q.view} filters={{ assigneeId: q.assigneeId, recurrence: q.recurrence, propertyId: q.propertyId }} people={r.data.people} templates={t.ok ? t.data : []} occurrences={r.data.occurrences} series={r.data.series} properties={ctx.properties} startAdding={sp.new === "1"} />
          </>
        );
      }}
    </FullHcGate>
  );
}
