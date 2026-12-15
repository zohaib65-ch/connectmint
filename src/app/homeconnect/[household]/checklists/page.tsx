import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getHcChecklists } from "@/features/home-connect/api";
import { ChecklistsScreen } from "@/features/home-connect/components/ChecklistsScreen";
import { FullHcGate } from "@/features/households/components/FullHcGate";
import { HouseholdProblem } from "@/features/households/components/HouseholdGate";

export const metadata: Metadata = { title: "Checklists" };

type Search = { tab?: string; checklist?: string; date?: string };
const isDate = (v?: string) => Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v));

/** Checklist Builder: add steps, repeat and assign; reusable templates and recurrence rules (shared with Lite). */
export default function HouseholdChecklistsPage({ params, searchParams }: { params: Promise<{ household: string }>; searchParams: Promise<Search> }) {
  return (
    <FullHcGate params={params} title="Checklists" permission="tasks.manage">
      {async (ctx) => {
        const sp = await searchParams;
        const tab = sp.tab === "templates" || sp.tab === "archived" ? sp.tab : "active";
        const date = isDate(sp.date) ? sp.date! : ctx.hc.today;
        const r = await getHcChecklists(ctx.scope, { status: tab === "archived" ? "archived" : "active", checklistId: tab === "templates" ? undefined : sp.checklist || undefined, date });
        if (!r.ok) return <HouseholdProblem base={ctx.base} problem={r.problem} title="Checklists" household={ctx.household} />;
        return (
          <>
            <PageHeader title="Checklists" description="Reusable routines with steps, a repeat rule and an assignee. Start from a template or build your own." />
            <ChecklistsScreen
              ctx={ctx.hc}
              tab={tab}
              checklists={r.data.checklists}
              templates={r.data.templates}
              archivedTemplates={r.data.archivedTemplates}
              people={r.data.people}
              open={r.data.open}
              date={date}
            />
          </>
        );
      }}
    </FullHcGate>
  );
}
