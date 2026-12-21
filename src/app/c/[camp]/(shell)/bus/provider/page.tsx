import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ProblemView } from "@/features/common/ProblemView";
import { getConnectTransport } from "@/features/connect/api";
import { CampTransport } from "@/features/connect/components/TransportScreens";

export const metadata: Metadata = { title: "Transport provider" };

/** Bus duty linked to a BusinessConnect transport provider: what the provider sees, who drives, invoices. */
export default function BusProviderPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="bus">
      {async (ctx) => {
        const base = `/c/${ctx.camp.slug}/bus`;
        const r = await getConnectTransport({ suite: "campconnect", tenantId: ctx.camp.campId });
        if (!r.ok) return <ProblemView ctx={ctx} problem={r.problem} title="Transport provider" breadcrumbs={[{ label: "Bus duty", href: base }]} feature="bus" featureName="Bus duty" denied="Transport providers are managed by the bus coordinator and camp admins." errorTitle="We couldn't load the transport provider. Try again." />;
        return (
          <div className="space-y-6">
            <PageHeader title="Transport provider" description="Enrolment, manifests, volunteer duties and notifications stay in Bus duty. The provider runs drivers, vehicles and invoices." breadcrumbs={[{ label: "Bus duty", href: base }]} />
            <CampTransport campId={ctx.camp.campId} base={base} data={r.data} />
          </div>
        );
      }}
    </SectionGate>
  );
}
