import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { localDateInZone } from "@/lib/format/date";
import { getExpenseDetail, getFinanceContext, getRequestForm } from "@/features/finance/api";
import { CFinanceGate, CProblem } from "@/features/finance/components/CGate";
import { ExpenseDetail } from "@/features/finance/components/expenses/ExpenseDetail";
import { expenseStatusBadge } from "@/features/finance/labels";

export const metadata: Metadata = { title: "Expense" };

const DENIED = "Only finance officers and camp admins can open expense details.";

/** FIN-08 Expense detail (FIN/ADM). */
export default function ExpenseDetailPage({ params }: { params: Promise<{ camp: string; expenseId: string }> }) {
  return (
    <CFinanceGate params={params}>
      {async (ctx) => {
        if (!ctx.full)
          return (
            <>
              <PageHeader title="Expense" />
              <PermissionDenied reason={DENIED} backHref={`${ctx.base}/finance/expenses`} backLabel="Back to expenses" />
            </>
          );
        const { expenseId } = await params;
        const [res, fin, form] = await Promise.all([
          getExpenseDetail(ctx.campId, expenseId),
          getFinanceContext(ctx.campId),
          getRequestForm(ctx.campId),
        ]);
        if (!res.ok)
          return <CProblem ctx={ctx} title="Expense" problem={res.problem} denied={DENIED} error="We couldn't load this expense. Try again." />;
        const { expense, audit } = res.data;
        const years = fin.ok ? fin.data.fiscalYears : [];
        const baseCurrency =
          (form.ok ? form.data.settings.baseCurrency : undefined) ?? years.find((y) => y.id === expense.fiscalYearId)?.baseCurrency ?? expense.baseAmounts.committed.currency;
        return (
          <div className="w-full">
            <OfflineBanner />
            <PageHeader
              title={`${expense.reference} ${expense.description}`}
              breadcrumbs={[{ label: "Expenses", href: `${ctx.base}/finance/expenses` }, { label: expense.reference }]}
              actions={<StatusBadge {...expenseStatusBadge[expense.status]} />}
            />
            <ExpenseDetail
              campId={ctx.campId}
              base={ctx.base}
              timeZone={ctx.timeZone}
              today={localDateInZone(new Date(), ctx.timeZone)}
              baseCurrency={baseCurrency}
              expense={expense}
              audit={audit}
              years={years}
            />
          </div>
        );
      }}
    </CFinanceGate>
  );
}
