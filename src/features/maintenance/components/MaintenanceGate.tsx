import type { ReactNode } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { TenantDenied } from "@/components/layout/TenantDenied";
import { PlanGate } from "@/components/shared/gating/PlanGate";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { can } from "@/lib/permissions/access";
import { resolveCamp, type CampContext } from "@/lib/tenant/resolve";

export type MaintenanceCtx = CampContext & {
  base: string;
  isResident: boolean;
  isCrew: boolean;
  isStaff: boolean;
  canManage: boolean;
};

/**
 * Maintenance routes serve residents, staff (MNT-02), crew (MNT-03, MNT-05) and coordinators, so they can't use
 * the "maintenance" section's role check. Tenant denial and the plan gate match SectionGate; each page then
 * applies its own role rule, and the API is the real control.
 */
export async function MaintenanceGate({
  params,
  title,
  allowed,
  deniedReason,
  children,
}: {
  params: Promise<{ camp: string }>;
  title: string;
  allowed: (ctx: MaintenanceCtx) => boolean;
  deniedReason: string;
  children: (ctx: MaintenanceCtx) => ReactNode;
}) {
  const { camp: slug } = await params;
  const resolution = await resolveCamp(slug);
  if (!resolution.ok) return <TenantDenied resolution={resolution} />;
  const c = resolution.ctx;
  const roles = new Set(c.access.roles.map((r) => r.role));
  const ctx: MaintenanceCtx = {
    ...c,
    base: `/c/${c.camp.slug}`,
    isResident: roles.has("resident"),
    isCrew: roles.has("maintenance_crew"),
    isStaff: roles.has("household_staff"),
    canManage: can(c.access, "maintenance.manage"),
  };
  if (!c.camp.features.includes("maintenance")) {
    return (
      <>
        <PageHeader title={title} />
        <PlanGate
          feature="maintenance"
          featureName="Maintenance"
          features={c.camp.features}
          isAdmin={can(c.access, "billing.manage")}
          billingHref={`${ctx.base}/admin`}
        >
          {null}
        </PlanGate>
      </>
    );
  }
  if (!allowed(ctx)) {
    return (
      <>
        <PageHeader title={title} />
        <PermissionDenied reason={deniedReason} backHref={`${ctx.base}/home`} backLabel="Go to Home" />
      </>
    );
  }
  return <>{children(ctx)}</>;
}
