import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { getMembers, getProjects, getTasks } from "@/features/businesses/api";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { ProjectHeader, TasksScreen } from "@/features/businesses/components/TaskScreens";
import { can } from "@/features/businesses/labels";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Project" };

type Search = { view?: string; status?: string; assignee?: string };

/** One project's board (default) or list. A project outside the viewer's locations gets the neutral denial. */
export default function BusinessProjectPage({ params, searchParams }: { params: Promise<{ slug: string; projectId: string }>; searchParams: Promise<Search> }) {
  return (
    <BusinessGate params={params} title="Project" permission="tasks.view" module="tasks">
      {async ({ business, base }) => {
        const [{ projectId }, sp, projects, tasks, members] = await Promise.all([params, searchParams, getProjects(business.id, null), getTasks(business.id, null), can(business, "tasks.manage") ? getMembers(business.id, null) : Promise.resolve(null)]);
        if (!projects.ok) return <BusinessProblem base={base} problem={projects.problem} title="Project" business={business} />;
        if (!tasks.ok) return <BusinessProblem base={base} problem={tasks.problem} title="Project" business={business} />;
        const project = projects.data.find((p) => p.id === projectId);
        const crumbs = [{ label: "Tasks", href: `${base}/tasks` }, { label: "Projects", href: `${base}/tasks/projects` }];
        if (!project)
          return (
            <>
              <PageHeader title="Project" breadcrumbs={crumbs} />
              <PermissionDenied reason="This project isn’t shared with you, or the link is wrong. Open one of your projects instead." backHref={`${base}/tasks/projects`} backLabel="All projects" />
            </>
          );
        return (
          <div>
            <PageHeader title={project.name} breadcrumbs={crumbs} />
            <ProjectHeader business={business} project={project} />
            <TasksScreen
              business={business}
              tasks={tasks.data.filter((t) => t.projectId === project.id)}
              members={members && members.ok ? members.data : []}
              projects={[project]}
              location={null}
              today={localDateInZone(new Date(), business.timeZone)}
              creating={false}
              view={sp.view === "list" ? "list" : "board"}
              basePath={`${base}/tasks/projects/${project.id}`}
              project={project}
              initial={{ status: sp.status, assignee: sp.assignee }}
            />
          </div>
        );
      }}
    </BusinessGate>
  );
}
