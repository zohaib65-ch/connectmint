import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getHcGroceries, type GroceryTab } from "@/features/home-connect/api";
import { GroceriesScreen } from "@/features/home-connect/components/GroceriesScreen";
import { HcGate, hcProblem } from "@/features/home-connect/components/HcGate";
import { HcNav } from "@/features/home-connect/components/HcNav";

export const metadata: Metadata = { title: "Groceries" };

const TABS: GroceryTab[] = ["requests", "lists", "inventory", "expenses"];
const GROUPS = ["status", "store", "category", "priority", "budget", "menu"] as const;
type Search = { tab?: string; group?: string; lists?: string; list?: string; month?: string };

/** HCL-07 Grocery Manager. Staff are sent to their own grocery screen (STF-03). */
export default async function GroceriesPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const tab = TABS.includes(sp.tab as GroceryTab) ? (sp.tab as GroceryTab) : sp.list ? "lists" : "requests";
  const groupBy = GROUPS.includes(sp.group as (typeof GROUPS)[number]) ? (sp.group as (typeof GROUPS)[number]) : "status";
  const listStatus = sp.lists === "reconciled" ? "reconciled" : "active";
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : "";
  return (
    <HcGate params={params} title="Groceries" staff="groceries">
      {async (ctx) => {
        const crumbs = [{ label: "My household", href: ctx.hcBase }, { label: "Groceries" }];
        const r = await getHcGroceries(ctx.campId, { tab, listStatus, listId: sp.list || undefined, month: month || ctx.summary.date.slice(0, 7) });
        if (!r.ok) return hcProblem(ctx, r.problem, "Groceries", { breadcrumbs: crumbs, errorTitle: "We couldn’t load groceries", backHref: `${ctx.hcBase}/groceries`, backLabel: "Go to Groceries" });
        return (
          <>
            <PageHeader title="Groceries" description="Requests, the approved list, shopping lists, inventory and purchase history." breadcrumbs={crumbs} />
            <HcNav ctx={ctx} active="groceries" />
            <GroceriesScreen
              ctx={{ campId: ctx.campId, hcBase: ctx.hcBase, householdId: ctx.householdId, currency: ctx.currency, manager: ctx.manager, today: ctx.summary.date, base: ctx.base }}
              tab={tab}
              groupBy={groupBy}
              listStatus={listStatus}
              month={month || ctx.summary.date.slice(0, 7)}
              items={r.data.items}
              stores={r.data.stores}
              budgetLabels={r.data.budgetLabels}
              people={r.data.people}
              lists={r.data.lists}
              list={r.data.list}
              inventory={r.data.inventory}
              expenses={r.data.expenses}
            />
          </>
        );
      }}
    </HcGate>
  );
}
