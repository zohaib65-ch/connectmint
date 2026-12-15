import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getHcGroceries, getHcGroceryBudgets, getHcRecurringOrders, type GroceryTab } from "@/features/home-connect/api";
import { GroceriesScreen } from "@/features/home-connect/components/GroceriesScreen";
import { FullHcGate } from "@/features/households/components/FullHcGate";
import { BudgetsTab, RecurringOrdersTab } from "@/features/households/components/FullGroceries";
import { HouseholdProblem } from "@/features/households/components/HouseholdGate";
import { can } from "@/features/households/labels";

export const metadata: Metadata = { title: "Groceries" };

const LITE_TABS: GroceryTab[] = ["requests", "lists", "inventory", "expenses"];
const GROUPS = ["status", "store", "category", "priority", "budget", "menu"] as const;
type Search = { tab?: string; group?: string; lists?: string; list?: string; month?: string };

const monthsBefore = (month: string, n: number) =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 - i, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });

/**
 * Grocery Manager for a standalone household: staff request → household review → approved list → assigned shopper →
 * purchased → receipt → pantry and expenses (shared with Lite), plus budgets and recurring orders (full HomeConnect).
 */
export default function HouseholdGroceriesPage({ params, searchParams }: { params: Promise<{ household: string }>; searchParams: Promise<Search> }) {
  return (
    <FullHcGate params={params} title="Groceries">
      {async (ctx) => {
        const sp = await searchParams;
        const budgets = can(ctx.household, "budgets.view");
        const extraIds = [...(budgets ? ["budgets"] : []), "recurring"];
        const tab = extraIds.includes(sp.tab ?? "") ? sp.tab! : LITE_TABS.includes(sp.tab as GroceryTab) ? (sp.tab as GroceryTab) : sp.list ? "lists" : "requests";
        const groupBy = GROUPS.includes(sp.group as (typeof GROUPS)[number]) ? (sp.group as (typeof GROUPS)[number]) : "status";
        const listStatus = sp.lists === "reconciled" ? "reconciled" : "active";
        const thisMonth = ctx.hc.today.slice(0, 7);
        const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : thisMonth;
        const liteTab = LITE_TABS.includes(tab as GroceryTab) ? (tab as GroceryTab) : "requests";
        const [r, b, o] = await Promise.all([
          getHcGroceries(ctx.scope, { tab: liteTab, listStatus, listId: sp.list || undefined, month }),
          tab === "budgets" ? getHcGroceryBudgets(ctx.scope, month) : null,
          tab === "recurring" ? getHcRecurringOrders(ctx.scope) : null,
        ]);
        if (!r.ok) return <HouseholdProblem base={ctx.base} problem={r.problem} title="Groceries" household={ctx.household} />;
        const full = { campId: ctx.scope, currency: ctx.hc.currency, manager: ctx.hc.manager, today: ctx.hc.today };
        const extra =
          tab === "budgets" && b ? (
            b.ok ? <BudgetsTab ctx={full} report={b.data} months={monthsBefore(thisMonth, 12)} /> : <HouseholdProblem base={ctx.base} problem={b.problem} title="Budgets" household={ctx.household} header={false} />
          ) : tab === "recurring" && o ? (
            o.ok ? <RecurringOrdersTab ctx={full} orders={o.data} people={r.data.people} budgetLabels={r.data.budgetLabels} /> : <HouseholdProblem base={ctx.base} problem={o.problem} title="Recurring orders" household={ctx.household} header={false} />
          ) : null;
        return (
          <>
            <PageHeader title="Groceries" description="Requests, the approved list, shopping lists with a shopper, the pantry, budgets and recurring orders." />
            <GroceriesScreen
              ctx={{ ...ctx.hc, full: true }}
              tab={tab}
              groupBy={groupBy}
              listStatus={listStatus}
              month={month}
              items={r.data.items}
              stores={r.data.stores}
              budgetLabels={r.data.budgetLabels}
              people={r.data.people}
              lists={r.data.lists}
              list={r.data.list}
              inventory={r.data.inventory}
              expenses={r.data.expenses}
              extraTabs={[...(budgets ? [{ id: "budgets", label: "Budgets" }] : []), { id: "recurring", label: "Recurring orders" }]}
              extra={extra}
            />
          </>
        );
      }}
    </FullHcGate>
  );
}
