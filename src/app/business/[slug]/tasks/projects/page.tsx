import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getClients, getMembers, getProjects } from "@/features/businesses/api";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { ProjectsScreen, TasksNav } from "@/features/businesses/components/TaskScreens";
import { can, moduleOn } from "@/features/businesses/labels";

export const metadata: Metadata = { title: "Projects" };

/** Projects at the viewer's locations; staff see the ones they have tasks in. */
export default function BusinessProjectsPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="Projects" permission="tasks.view" module="tasks">
      {async ({ business, base, location }) => {
        const manage = can(business, "tasks.manage");
        const [projects, members, clients] = await Promise.all([
          getProjects(business.id, location),
          manage ? getMembers(business.id, location) : Promise.resolve(null),
          manage && moduleOn(business, "clients") && can(business, "clients.view") ? getClients(business.id, location) : Promise.resolve(null),
        ]);
        if (!projects.ok) return <BusinessProblem base={base} problem={projects.problem} title="Projects" business={business} />;
        return (
          <div>
            <PageHeader title="Tasks" description="Projects group the tasks for one job, each with its own board." />
            <TasksNav business={business} active="projects" />
            <ProjectsScreen business={business} projects={projects.data} members={members && members.ok ? members.data : []} clients={clients && clients.ok ? clients.data : []} location={location} base={base} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
