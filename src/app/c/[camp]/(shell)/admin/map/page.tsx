import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { TenantDenied } from "@/components/layout/TenantDenied";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { getMapVersions } from "@/features/map/api";
import { AdminMapScreen } from "@/features/map/components/AdminMapScreen";
import { MapError } from "@/features/map/components/MapError";
import { can } from "@/lib/permissions/access";
import { resolveCamp } from "@/lib/tenant/resolve";

export const metadata: Metadata = { title: "Camp map" };

const DENIED = "Only camp admins can manage the camp map.";

/** ADM-09. Camp admins only; the API also answers 403 for anyone else. */
export default async function AdminMapPage({ params }: { params: Promise<{ camp: string }> }) {
  const { camp: slug } = await params;
  const resolution = await resolveCamp(slug);
  if (!resolution.ok) return <TenantDenied resolution={resolution} />;
  const { camp, access } = resolution.ctx;
  const base = `/c/${camp.slug}`;
  const header = <PageHeader title="Camp map" />;
  const denied = (
    <>
      {header}
      <PermissionDenied reason={DENIED} backHref={`${base}/home`} backLabel="Go to Home" />
    </>
  );
  if (!can(access, "admin.access")) return denied;

  const result = await getMapVersions(camp.campId);
  if (!result.ok) {
    if (result.problem.status === 403) return denied;
    if (result.problem.status === 404)
      return (
        <>
          {header}
          <PermissionDenied variant="tenant" />
        </>
      );
    return (
      <>
        {header}
        <MapError title="We couldn't load the camp map" description="Try again." requestId={result.problem.requestId} />
      </>
    );
  }
  return <AdminMapScreen campId={camp.campId} base={base} timeZone={camp.timeZone} versions={result.data} />;
}
