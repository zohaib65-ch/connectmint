import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getPayroll } from "@/features/households/api";
import { HouseholdGate, HouseholdProblem } from "@/features/households/components/HouseholdGate";
import { PayrollScreen } from "@/features/households/components/Payroll";

export const metadata: Metadata = { title: "Payroll" };

type Search = { tab?: string; period?: string };

/** M3 Batch 3 payroll: pay periods from timesheets or salary, pay records, payments and history. Payroll permission only. */
export default function HouseholdPayrollPage({ params, searchParams }: { params: Promise<{ household: string }>; searchParams: Promise<Search> }) {
  return (
    <HouseholdGate params={params} title="Payroll" permission="payroll.view" feature="hc.payroll">
      {async ({ household, base }) => {
        const sp = await searchParams;
        const tab = sp.tab === "records" || sp.tab === "history" ? sp.tab : "period";
        const r = await getPayroll(household.id, sp.period);
        if (!r.ok) return <HouseholdProblem base={base} problem={r.problem} title="Payroll" household={household} />;
        const today = new Intl.DateTimeFormat("en-CA", { timeZone: household.timeZone }).format(new Date());
        return (
          <>
            <PageHeader title="Payroll" description="What each person is paid: pay records, pay periods worked out from timesheets, payments and history." />
            <PayrollScreen ctx={{ householdId: household.id, slug: household.slug, currency: household.currency, today }} overview={r.data.overview} period={r.data.period} tab={tab} />
          </>
        );
      }}
    </HouseholdGate>
  );
}
