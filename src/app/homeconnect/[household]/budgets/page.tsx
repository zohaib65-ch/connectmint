import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getHouseholdBudgets, getProperties, getSpending } from "@/features/households/api";
import { HouseholdBudgetsScreen, type SpendGroup, type SpendRange } from "@/features/households/components/HouseholdBudgets";
import { HouseholdGate, HouseholdProblem } from "@/features/households/components/HouseholdGate";

export const metadata: Metadata = { title: "Budgets" };

type Search = { tab?: string; month?: string; range?: string; group?: string };
const RANGES: SpendRange[] = ["month", "3m", "6m", "year"];
const GROUPS: SpendGroup[] = ["category", "property", "month"];
const monthsBack = (month: string, n: number) => {
  const d = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 - n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

/** M3 Batch 3 household budgets: category budgets against actual, and the spending report. Budgets permission only. */
export default function HouseholdBudgetsPage({ params, searchParams }: { params: Promise<{ household: string }>; searchParams: Promise<Search> }) {
  return (
    <HouseholdGate params={params} title="Budgets" permission="budgets.view">
      {async ({ household, base }) => {
        const sp = await searchParams;
        const tab = sp.tab === "spending" ? "spending" : "budgets";
        const today = new Intl.DateTimeFormat("en-CA", { timeZone: household.timeZone }).format(new Date());
        const thisMonth = today.slice(0, 7);
        const months = Array.from({ length: 12 }, (_, i) => monthsBack(thisMonth, i));
        const month = months.includes(sp.month ?? "") ? sp.month! : thisMonth;
        const range = RANGES.includes(sp.range as SpendRange) ? (sp.range as SpendRange) : "month";
        const group = GROUPS.includes(sp.group as SpendGroup) ? (sp.group as SpendGroup) : "category";
        const from = range === "month" ? `${thisMonth}-01` : `${monthsBack(thisMonth, range === "3m" ? 2 : range === "6m" ? 5 : 11)}-01`;
        const [b, s, p] = await Promise.all([
          tab === "budgets" ? getHouseholdBudgets(household.id, month) : null,
          tab === "spending" ? getSpending(household.id, { from, to: today }) : null,
          getProperties(household.id),
        ]);
        const failed = (b && !b.ok ? b.problem : null) ?? (s && !s.ok ? s.problem : null);
        if (failed) return <HouseholdProblem base={base} problem={failed} title="Budgets" household={household} />;
        return (
          <>
            <PageHeader title="Budgets" description="Monthly budgets for groceries, staff, maintenance, utilities and other costs, against what you actually spent." />
            <HouseholdBudgetsScreen
              ctx={{ householdId: household.id, slug: household.slug, currency: household.currency, today, properties: p.ok ? p.data.map((x) => ({ id: x.id, name: x.name })) : [] }}
              tab={tab}
              report={b?.ok ? b.data : null}
              months={months}
              spending={s?.ok ? s.data : null}
              range={range}
              group={group}
            />
          </>
        );
      }}
    </HouseholdGate>
  );
}
