import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { localDateInZone } from "@/lib/format/date";
import { getExpenses } from "@/features/businesses/api";
import { ExpensesScreen, FinanceNav } from "@/features/businesses/components/MoneyScreens";

export const metadata: Metadata = { title: "Expenses" };

/** Expenses with receipts; finance approves. */
export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="Expenses" anyOf={["finance.view", "bookings.manage"]} module="invoicing">
      {async ({ business, base, location }) => {
        const today = localDateInZone(new Date(), business.timeZone);
        const r = await getExpenses(business.id, location);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Expenses" business={business} />;
        return (
          <div>
            <PageHeader title="Finance" description="What the business spends, with receipts and approval." />
            <FinanceNav business={business} active="expenses" />
            <ExpensesScreen business={business} expenses={r.data} today={today} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
