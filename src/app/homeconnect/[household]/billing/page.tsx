import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { InvoicesScreen } from "@/features/admin/components/InvoicesScreen";
import { getHouseholdBilling } from "@/features/households/api";
import { HouseholdBillingScreen } from "@/features/households/components/HouseholdBilling";
import { HouseholdGate, HouseholdProblem } from "@/features/households/components/HouseholdGate";

export const metadata: Metadata = { title: "Plan and billing" };

const PAGE_SIZE = 10;
type SP = Promise<{ checkout?: string; status?: string; page?: string }>;

/** M3 independent household subscription: plan status, trial, monthly/annual, hosted checkout, invoices. Owner only. */
export default function HouseholdBillingPage({ params, searchParams }: { params: Promise<{ household: string }>; searchParams: SP }) {
  return (
    <HouseholdGate params={params} title="Plan and billing" permission="billing.manage">
      {async ({ household, base }) => {
        if (household.subscription.plan === "lite") redirect(`${base}/upgrade`);
        const [sp, r] = await Promise.all([searchParams, getHouseholdBilling(household.id)]);
        if (!r.ok) return <HouseholdProblem base={base} problem={r.problem} title="Plan and billing" household={household} />;
        const status = ["paid", "open", "failed", "void"].includes(sp.status ?? "") ? sp.status : undefined;
        const filtered = r.data.invoices.filter((i) => !status || i.status === status);
        const page = Math.max(1, Math.min(Number(sp.page) || 1, Math.ceil(filtered.length / PAGE_SIZE) || 1));
        const returned = sp.checkout === "success" || sp.checkout === "cancel" ? sp.checkout : undefined;
        return (
          <div className="space-y-6">
            <PageHeader title="Plan and billing" description={`${household.name}’s own HomeConnect subscription. It doesn’t depend on any camp.`} />
            <HouseholdBillingScreen household={household} sub={r.data.subscription} plans={r.data.plans} returned={returned} />
            <SectionCard title="Invoices">
              <InvoicesScreen
                base={base}
                path={`${base}/billing`}
                timeZone={household.timeZone}
                data={{ items: filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), total: filtered.length, page, pageSize: PAGE_SIZE }}
                query={{ status }}
              />
            </SectionCard>
          </div>
        );
      }}
    </HouseholdGate>
  );
}
