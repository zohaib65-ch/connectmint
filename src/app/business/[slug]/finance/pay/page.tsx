import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { addDays } from "@/features/home-connect/labels";
import { localDateInZone } from "@/lib/format/date";
import { getPayRun } from "@/features/businesses/api";
import { FinanceNav, PayScreen } from "@/features/businesses/components/MoneyScreens";

export const metadata: Metadata = { title: "Pay" };

const monday = (d: string) => addDays(d, -((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7));

/** Weekly pay calculation (`?week=`, defaults to last week). */
export default function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ week?: string }> }) {
  return (
    <BusinessGate params={params} title="Pay" permission="finance.view" module="timesheets">
      {async ({ business, base }) => {
        const today = localDateInZone(new Date(), business.timeZone);
        const sp = await searchParams;
        const week = sp.week && /^\d{4}-\d{2}-\d{2}$/.test(sp.week) ? monday(sp.week) : addDays(monday(today), -7);
        const r = await getPayRun(business.id, week);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Pay" business={business} />;
        return (
          <div>
            <PageHeader title="Finance" description="Pay from approved timesheets: hours, overtime and rates." />
            <FinanceNav business={business} active="pay" />
            <PayScreen business={business} run={r.data} today={today} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
