import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { TenantDenied } from "@/components/layout/TenantDenied";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { load } from "@/features/admin/api";
import { AccessRefresh } from "@/features/coordinator/components/AccessRefresh";
import { CoordinatorDashboard } from "@/features/coordinator/components/CoordinatorDashboard";
import { can } from "@/lib/permissions/access";
import { resolveCamp } from "@/lib/tenant/resolve";

export const metadata: Metadata = { title: "Coordinator dashboard" };

/** COO-02: one delegation's tools, spending meter and end date. Ended delegations answer 403 and show the denial. */
export default async function CoordinatorDashboardPage({ params }: { params: Promise<{ camp: string; delegationId: string }> }) {
  const { camp: slug, delegationId } = await params;
  const resolution = await resolveCamp(slug);
  if (!resolution.ok) return <TenantDenied resolution={resolution} />;
  const { camp, me, access } = resolution.ctx;
  const base = `/c/${camp.slug}`;
  const result = await load("myDelegation", camp.campId, delegationId);
  const crumbs = [{ label: "Coordinator", href: `${base}/coordinator` }, { label: result.ok ? result.data.areaLabel : "Dashboard" }];
  return (
    <>
      <OfflineBanner />
      <AccessRefresh userId={me.id} />
      <PageHeader
        title={result.ok ? result.data.areaLabel : "Coordinator dashboard"}
        description={
          result.ok
            ? (result.data.mode === "full" ? "Full control" : "Your chosen tools") +
              (result.data.committee ? ` · ${result.data.committee.name}` : "")
            : undefined
        }
        breadcrumbs={crumbs}
      />
      {result.ok ? (
        <CoordinatorDashboard
          campId={camp.campId}
          base={base}
          timeZone={camp.timeZone}
          d={result.data}
          features={camp.features}
          isAdmin={can(access, "admin.access")}
        />
      ) : result.problem.status === 403 ? (
        <PermissionDenied
          reason={result.problem.detail ?? "This delegation isn't active."}
          backHref={`${base}/coordinator`}
          backLabel="Back to Coordinator"
        />
      ) : result.problem.status === 404 ? (
        <PermissionDenied variant="tenant" backHref={`${base}/coordinator`} backLabel="Back to Coordinator" />
      ) : (
        <ErrorState requestId={result.problem.requestId} />
      )}
    </>
  );
}
