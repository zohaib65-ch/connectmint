import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getMembers, getRecurring } from "@/features/businesses/api";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { RecurringScreen, TasksNav } from "@/features/businesses/components/TaskScreens";

export const metadata: Metadata = { title: "Recurring checklists" };

/** Checklists that repeat (daily, on chosen weekdays, monthly); each due date makes a task. Managers only. */
export default function BusinessChecklistsPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="Recurring checklists" permission="tasks.manage" module="tasks">
      {async ({ business, base, location }) => {
        const [list, members] = await Promise.all([getRecurring(business.id, location), getMembers(business.id, location)]);
        if (!list.ok) return <BusinessProblem base={base} problem={list.problem} title="Recurring checklists" business={business} />;
        return (
          <div>
            <PageHeader title="Tasks" description="Routine checks that arrive as tasks on time." />
            <TasksNav business={business} active="checklists" />
            <RecurringScreen business={business} list={list.data} members={members.ok ? members.data : []} location={location} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
