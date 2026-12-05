import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import type { ExpenseQuery, ExpenseSourceType, ExpenseStatus } from "@/lib/api/domains/finance/types";
import { getExpenseDetail, getExpenses, getRequestForm, PAGE_SIZE } from "@/features/finance/api";
import { CFinanceGate, CProblem } from "@/features/finance/components/CGate";
import {
  ExpenseFilters,
  ExpenseHeaderActions,
  ExpenseSummaryDialog,
  ExpenseTable,
  type ExpenseTab,
} from "@/features/finance/components/expenses/ExpensesList";

export const metadata: Metadata = { title: "Expenses" };

const DENIED = "You don't have access to expenses. Committee leads see their own committee's expenses.";
const TABS: ExpenseTab[] = ["open", "paid", "cancelled", "all"];
const STATUSES: ExpenseStatus[] = ["committed", "partially_paid", "paid", "partially_refunded", "refunded", "cancelled"];
const SOURCES: ExpenseSourceType[] = ["request", "event", "direct"];
const ISO = /^\d{4}-\d{2}-\d{2}$/;

type Search = Promise<Record<string, string | undefined>>;

/** FIN-07 Expenses and commitments. */
export default function ExpensesPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Search }) {
  return (
    <CFinanceGate params={params}>
      {async (ctx) => {
        const sp = await searchParams;
        const tab = (TABS.includes(sp.tab as ExpenseTab) ? sp.tab : "open") as ExpenseTab;
        const status = STATUSES.includes(sp.status as ExpenseStatus) ? (sp.status as ExpenseStatus) : undefined;
        const source = SOURCES.includes(sp.source as ExpenseSourceType) ? (sp.source as ExpenseSourceType) : undefined;
        const page = Math.max(1, Math.trunc(Number(sp.page)) || 1);
        const filters = {
          ...(sp.committee ? { committeeId: sp.committee } : {}),
          ...(source ? { source } : {}),
          ...(sp.currency && /^[A-Z]{3}$/.test(sp.currency) ? { currency: sp.currency } : {}),
          ...(sp.from && ISO.test(sp.from) ? { from: sp.from } : {}),
          ...(sp.to && ISO.test(sp.to) ? { to: sp.to } : {}),
          ...(sp.q?.trim() ? { q: sp.q.trim() } : {}),
        };
        const query: ExpenseQuery = {
          ...(sp.fy ? { fiscalYearId: sp.fy } : {}),
          ...filters,
          ...(status ? { status } : tab === "all" ? {} : { status: tab === "open" ? "open" : tab }),
          cursor: page > 1 ? String((page - 1) * PAGE_SIZE) : null,
        };
        const [res, form, summary] = await Promise.all([
          getExpenses(ctx.campId, query),
          getRequestForm(ctx.campId),
          sp.expense && !ctx.full ? getExpenseDetail(ctx.campId, sp.expense) : Promise.resolve(null),
        ]);
        if (!res.ok) return <CProblem ctx={ctx} title="Expenses" problem={res.problem} denied={DENIED} error="We couldn't load expenses. Try again." />;
        const { fiscalYears, page: data, allocations } = res.data;
        const year = fiscalYears.find((y) => y.id === sp.fy) ?? fiscalYears.find((y) => y.status === "open") ?? fiscalYears[0];
        const settings = form.ok ? form.data.settings : null;
        const view = {
          campId: ctx.campId,
          base: ctx.base,
          full: ctx.full,
          timeZone: ctx.timeZone,
          currencies: settings?.enabledCurrencies ?? [year?.baseCurrency ?? "AED"],
          baseCurrency: settings?.baseCurrency ?? year?.baseCurrency ?? "AED",
        };
        const committees = [...new Map(allocations.map((a) => [a.committee.id, a.committee.name])).entries()].map(([value, label]) => ({ value, label }));
        return (
          <div className="w-full">
            <OfflineBanner />
            <PageHeader
              title="Expenses"
              description="Every commitment and expense, with what is paid and what is still owed."
              actions={<ExpenseHeaderActions ctx={view} committees={committees} allocations={allocations} year={year} />}
            />
            <div className="flex flex-col gap-4">
              <ExpenseFilters ctx={view} years={fiscalYears} yearId={year?.id ?? ""} tab={tab} />
              <ExpenseTable
                ctx={view}
                page={data}
                pageNumber={page}
                pageSize={PAGE_SIZE}
                filtered={Boolean(status || Object.keys(filters).length)}
                yearName={year?.name ?? "this year"}
              />
            </div>
            <ExpenseSummaryDialog
              ctx={view}
              summary={summary ? (summary.ok ? { ok: true, expense: summary.data.expense } : { ok: false, problem: summary.problem }) : null}
            />
          </div>
        );
      }}
    </CFinanceGate>
  );
}
