import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { TenantDenied } from "@/components/layout/TenantDenied";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PageState } from "@/components/shared/states/PageState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { load } from "@/features/admin/api";
import { AccessRefresh } from "@/features/coordinator/components/AccessRefresh";
import { CoordinatorHome } from "@/features/coordinator/components/CoordinatorHome";
import { resolveCamp } from "@/lib/tenant/resolve";

export const metadata: Metadata = { title: "Coordinator" };

/**
 * COO-01: the coordinator's delegations. Not behind SectionGate: someone whose delegations all ended still opens
 * this page to see them; anyone who never held one gets PermissionDenied.
 */
export default async function CoordinatorPage({ params }: { params: Promise<{ camp: string }> }) {
  const { camp: slug } = await params;
  const resolution = await resolveCamp(slug);
  if (!resolution.ok) return <TenantDenied resolution={resolution} />;
  const { camp, me } = resolution.ctx;
  const base = `/c/${camp.slug}`;
  const header = <PageHeader title="Coordinator" description="The areas you coordinate, your tools and your spending limits." />;
  const result = await load("myDelegations", camp.campId);
  return (
    <>
      <OfflineBanner />
      <AccessRefresh userId={me.id} />
      {header}
      <PageState result={result}>
        {(items) =>
          items.length ? (
            <CoordinatorHome base={base} timeZone={camp.timeZone} items={items} />
          ) : (
            <PermissionDenied reason="You don't coordinate any area in this camp. A camp admin can appoint you." backHref={`${base}/home`} backLabel="Go to Home" />
          )
        }
      </PageState>
    </>
  );
}
