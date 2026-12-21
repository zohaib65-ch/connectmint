import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { InvoicesScreen } from "@/features/admin/components/InvoicesScreen";
import { getBilling } from "@/features/businesses/api";
import { SettingsNav } from "@/features/businesses/components/BusinessBits";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { BillingSettings } from "@/features/businesses/components/SettingsScreens";

export const metadata: Metadata = { title: "Plan and billing" };

const PAGE_SIZE = 10;
type SP = Promise<{ checkout?: string; status?: string; page?: string }>;

/** The business's own subscription: plan, trial, monthly/yearly, hosted checkout, downgrade, invoices. Owner only. */
export default function BusinessBillingPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: SP }) {
  return (
    <BusinessGate params={params} title="Plan and billing" permission="billing.manage">
      {async ({ business, base }) => {
        const [sp, r] = await Promise.all([searchParams, getBilling(business.id)]);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Plan and billing" business={business} />;
        const status = ["paid", "open", "failed", "void"].includes(sp.status ?? "") ? sp.status : undefined;
        const filtered = r.data.invoices.filter((i) => !status || i.status === status);
        const page = Math.max(1, Math.min(Number(sp.page) || 1, Math.ceil(filtered.length / PAGE_SIZE) || 1));
        const notice = sp.checkout === "success" || sp.checkout === "cancel" ? sp.checkout : undefined;
        return (
          <div>
            <PageHeader title="Settings" description={`${business.name}'s own subscription. It doesn't depend on any camp or household.`} />
            <SettingsNav business={business} active="billing" />
            <div className="space-y-6">
              <BillingSettings business={business} billing={r.data} notice={notice} />
              <SectionCard title="Invoices">
                <InvoicesScreen
                  base={base}
                  path={`${base}/settings/billing`}
                  timeZone={business.timeZone}
                  data={{ items: filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), total: filtered.length, page, pageSize: PAGE_SIZE }}
                  query={{ status }}
                />
              </SectionCard>
            </div>
          </div>
        );
      }}
    </BusinessGate>
  );
}
