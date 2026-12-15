import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { getStaffGroceries } from "@/features/home-connect/api";
import { StaffGroceriesScreen } from "@/features/home-connect/components/StaffScreens";
import { StaffWorkGate, WorkProblem } from "@/features/households/components/StaffWork";

export const metadata: Metadata = { title: "Groceries" };

/** Requests: groceries. Ask for items and shop the lists assigned to me (ticks queue offline). */
export default function StaffWorkGroceriesPage({ params, searchParams }: { params: Promise<{ household: string }>; searchParams: Promise<{ list?: string }> }) {
  return (
    <StaffWorkGate params={params} title="Groceries">
      {async (ctx) => {
        const sp = await searchParams;
        const crumbs = [{ label: "Requests", href: `${ctx.base}/requests` }, { label: "Groceries" }];
        const r = await getStaffGroceries(ctx.scope, ctx.workplace.householdId, sp.list || undefined);
        if (!r.ok) return <WorkProblem problem={r.problem} title="Groceries" base={ctx.base} breadcrumbs={crumbs} />;
        return (
          <>
            <PageHeader title={r.data.list ? r.data.list.list.title : "Groceries"} description={ctx.workplace.name} breadcrumbs={crumbs} />
            <NavTabs
              label="Requests"
              active="groceries"
              className="mb-4"
              tabs={[
                { id: "leave", label: "Leave", href: `${ctx.base}/requests` },
                { id: "groceries", label: "Groceries", href: `${ctx.base}/groceries` },
              ]}
            />
            <StaffGroceriesScreen ctx={ctx.ui} householdId={ctx.workplace.householdId} data={r.data.groceries} list={r.data.list} />
          </>
        );
      }}
    </StaffWorkGate>
  );
}
