import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { getPortal } from "@/features/businesses/api";
import { PortalHome } from "@/features/businesses/components/PortalScreens";

export const metadata: Metadata = { title: "My portal" };

/** Customer Portal: my portal. Only the signed-in client's own records. */
export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="My portal" permission="portal.use">
      {async ({ business, base }) => {
        const r = await getPortal(business.id);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="My portal" business={business} />;
        return (
          <div className="space-y-6">
            <PageHeader title="My portal" description="Your jobs, visits and forms." />
            <PortalHome business={business} portal={r.data} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
