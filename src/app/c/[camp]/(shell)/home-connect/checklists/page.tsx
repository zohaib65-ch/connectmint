import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getHcChecklists } from "@/features/home-connect/api";
import { ChecklistsScreen } from "@/features/home-connect/components/ChecklistsScreen";
import { HcGate, hcProblem } from "@/features/home-connect/components/HcGate";
import { HcNav } from "@/features/home-connect/components/HcNav";
import { isDate } from "@/features/home-connect/labels";

export const metadata: Metadata = { title: "Checklists" };

type Search = { tab?: string; checklist?: string; date?: string };

/** HCL-06 Checklist Builder. `?checklist=` opens one run (on phones it replaces the list); `?date=` moves the day. */
export default async function ChecklistsPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const tab = sp.tab === "templates" || sp.tab === "archived" ? sp.tab : "active";
  return (
    <HcGate params={params} title="Checklists">
      {async (ctx) => {
        const crumbs = [{ label: "My household", href: ctx.hcBase }, { label: "Checklists" }];
        const date = isDate(sp.date) ? sp.date : ctx.summary.date;
        const r = await getHcChecklists(ctx.campId, { status: tab === "archived" ? "archived" : "active", checklistId: tab === "templates" ? undefined : sp.checklist || undefined, date });
        if (!r.ok) return hcProblem(ctx, r.problem, "Checklists", { breadcrumbs: crumbs, errorTitle: "We couldn’t load checklists" });
        return (
          <>
            <PageHeader title="Checklists" description="Reusable routines with steps, a repeat rule and an assignee." breadcrumbs={crumbs} />
            <HcNav ctx={ctx} active="checklists" />
            <ChecklistsScreen
              ctx={{ campId: ctx.campId, hcBase: ctx.hcBase, timeZone: ctx.timeZone, householdId: ctx.householdId, manager: ctx.manager, today: ctx.summary.date }}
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
    </HcGate>
  );
}
