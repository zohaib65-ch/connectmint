import { MapIcon } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PageState } from "@/components/shared/states/PageState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { getCampMap } from "@/features/map/api";
import { MapError } from "@/features/map/components/MapError";
import { MapUpdateWatcher } from "@/features/map/components/MapUpdateWatcher";
import { MapScreen } from "@/features/map/components/MapScreen";
import { can } from "@/lib/permissions/access";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("map").title };

async function CampMapView({ campId, base, timeZone, isAdmin }: { campId: string; base: string; timeZone: string; isAdmin: boolean }) {
  const result = await getCampMap(campId);
  const header = <PageHeader title="Camp map" breadcrumbs={[{ label: "Home", href: `${base}/home` }, { label: "Camp map" }]} />;
  if (!result.ok && result.problem.status === 403)
    return (
      <>
        {header}
        <PermissionDenied reason="You can't open this map. Ask your camp admin." backHref={`${base}/home`} backLabel="Go to Home" />
      </>
    );
  if (!result.ok && result.problem.status >= 500)
    return (
      <>
        {header}
        <MapError
          title="We couldn't load the camp map"
          description="Check your connection and try again."
          requestId={result.problem.requestId}
        />
      </>
    );
  return (
    <PageState
      result={result}
      isEmpty={(map) => map === null}
      empty={
        <>
          {header}
          <MapUpdateWatcher campId={campId} versionId={null} />
          <EmptyState
            icon={MapIcon}
            title="No camp map yet"
            description="Your camp admin hasn't published a map. It will show here once it's ready."
            action={isAdmin ? <ButtonLink href={`${base}/admin/map`}>Upload a map</ButtonLink> : undefined}
          />
        </>
      }
    >
      {(map) =>
        map ? (
          <MapScreen
            campId={campId}
            map={map}
            timeZone={timeZone}
            backHref={`${base}/home`}
            manageHref={isAdmin ? `${base}/admin/map` : undefined}
          />
        ) : null
      }
    </PageState>
  );
}

/** MAP-01. Only the current published version, only for the camp in the URL (business rules 6 and 7). */
export default function MapPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="map">
      {({ camp, access }) => (
        <>
          <OfflineBanner />
          <CampMapView campId={camp.campId} base={`/c/${camp.slug}`} timeZone={camp.timeZone} isAdmin={can(access, "admin.access")} />
        </>
      )}
    </SectionGate>
  );
}
