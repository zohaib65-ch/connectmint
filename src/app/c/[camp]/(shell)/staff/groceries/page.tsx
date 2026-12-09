import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getStaffGroceries } from "@/features/home-connect/api";
import { hcProblem, StaffGate, staffUi } from "@/features/home-connect/components/HcGate";
import { EmployerSwitcher, StaffNav } from "@/features/home-connect/components/HcNav";
import { StaffGroceriesScreen } from "@/features/home-connect/components/StaffScreens";

export const metadata: Metadata = { title: "Groceries" };

/** STF-03 Staff groceries: request items, shopping lists (purchase ticks queue offline) and receipts. */
export default async function StaffGroceriesPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<{ household?: string; list?: string }> }) {
  const sp = await searchParams;
  return (
    <StaffGate params={params} household={sp.household} title="Groceries">
      {async (ctx) => {
        const crumbs = [{ label: "My work", href: ctx.staffBase }, { label: "Groceries" }];
        const r = await getStaffGroceries(ctx.campId, ctx.employer.householdId, sp.list || undefined);
        if (!r.ok) return hcProblem(ctx, r.problem, "Groceries", { breadcrumbs: crumbs, errorTitle: "We couldn’t load groceries", backHref: ctx.staffBase, backLabel: "Go to My work" });
        return (
          <>
            <PageHeader title={r.data.list ? r.data.list.list.title : "Groceries"} description={`House ${ctx.employer.houseNumber}`} breadcrumbs={crumbs} />
            <EmployerSwitcher ctx={ctx} path="/groceries" />
            <StaffNav ctx={ctx} active="groceries" />
            <StaffGroceriesScreen ctx={staffUi(ctx)} householdId={ctx.employer.householdId} data={r.data.groceries} list={r.data.list} />
          </>
        );
      }}
    </StaffGate>
  );
}
