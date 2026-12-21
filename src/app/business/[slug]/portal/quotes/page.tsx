import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { getPortal } from "@/features/businesses/api";
import { PortalQuotes } from "@/features/businesses/components/PortalScreens";

export const metadata: Metadata = { title: "Quotes" };

/** Customer Portal: quotes. Only the signed-in client's own records. */
export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="Quotes" permission="portal.use">
      {async ({ business, base }) => {
        const r = await getPortal(business.id);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Quotes" business={business} />;
        return (
          <div className="space-y-6">
            <PageHeader title="Quotes" description="Accept or decline quotes." />
            <PortalQuotes business={business} quotes={r.data.quotes} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
