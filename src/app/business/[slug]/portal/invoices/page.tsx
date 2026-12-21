import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { getPortal } from "@/features/businesses/api";
import { PortalInvoices } from "@/features/businesses/components/PortalScreens";

export const metadata: Metadata = { title: "Invoices" };

/** Customer Portal: invoices. Only the signed-in client's own records. */
export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="Invoices" permission="portal.use">
      {async ({ business, base }) => {
        const r = await getPortal(business.id);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Invoices" business={business} />;
        return (
          <div className="space-y-6">
            <PageHeader title="Invoices" description="What you owe and what you've paid." />
            <PortalInvoices business={business} portal={r.data} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
