import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getMembers, getProjects, getTasks } from "@/features/businesses/api";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { TasksNav, TasksScreen } from "@/features/businesses/components/TaskScreens";
import { can } from "@/features/businesses/labels";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Tasks" };

type Search = { new?: string; view?: string; status?: string; assignee?: string; project?: string };

/** Tasks as a list or a board (`?view=board`), filtered by `?status=`, `?assignee=`, `?project=`. `?new=1` opens the add dialog. */
export default function BusinessTasksPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Search> }) {
  return (
    <BusinessGate params={params} title="Tasks" permission="tasks.view" module="tasks">
      {async ({ business, base, location }) => {
        const manage = can(business, "tasks.manage");
        const [sp, tasks, members, projects] = await Promise.all([searchParams, getTasks(business.id, location), manage ? getMembers(business.id, location) : Promise.resolve(null), getProjects(business.id, location)]);
        if (!tasks.ok) return <BusinessProblem base={base} problem={tasks.problem} title="Tasks" business={business} />;
        const reviews = manage ? tasks.data.filter((t) => t.status === "review" && t.assignee?.id !== business.viewer.memberId).length : 0;
        return (
          <div>
            <PageHeader title="Tasks" description={manage ? "Assign work, follow it on the board and approve finished jobs." : "Work assigned to you. Tick the checklist, then mark it done."} />
            <TasksNav business={business} active="tasks" reviews={reviews} />
            <TasksScreen
              business={business}
              tasks={tasks.data}
              members={members && members.ok ? members.data : []}
              projects={projects.ok ? projects.data : []}
              location={location}
              today={localDateInZone(new Date(), business.timeZone)}
              creating={sp.new === "1"}
              view={sp.view === "board" ? "board" : "list"}
              basePath={`${base}/tasks`}
              initial={{ status: sp.status, assignee: sp.assignee, project: sp.project }}
            />
          </div>
        );
      }}
    </BusinessGate>
  );
}
