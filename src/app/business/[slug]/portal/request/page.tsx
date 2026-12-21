import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { getPortal } from "@/features/businesses/api";
import { PortalRequest } from "@/features/businesses/components/PortalScreens";

export const metadata: Metadata = { title: "Request a service" };

/** Customer Portal: request a service. Only the signed-in client's own records. */
export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="Request a service" permission="portal.use">
      {async ({ business, base }) => {
        const r = await getPortal(business.id);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Request a service" business={business} />;
        return (
          <div className="space-y-6">
            <PageHeader title="Request a service" description="Tell us what you need." />
            <PortalRequest business={business} portal={r.data} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
