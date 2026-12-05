import type { ReactNode } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { TenantDenied } from "@/components/layout/TenantDenied";
import { PlanGate } from "@/components/shared/gating/PlanGate";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { can, hasRole } from "@/lib/permissions/access";
import { sectionById } from "@/lib/permissions/sections";
import { resolveCamp, type CampContext } from "@/lib/tenant/resolve";

export type FinanceCtx = CampContext & {
  base: string;
  campId: string;
  timeZone: string;
  /** Finance officer or camp admin: whole-camp figures and every management action. */
  isFull: boolean;
  isAdmin: boolean;
  canBilling: boolean;
};

export const NO_FINANCE =
  "You don't have access to camp finances. Finance is open to finance officers, camp admins and committee leads.";

/**
 * Finance route guard (FIN-01, FIN-06, FIN-11, FIN-12): tenant denial, the finance section check, the plan gate
 * (Starter camps get PlanGate; no data is deleted), then the screen's own role rule. The API stays the real control.
 */
export async function FinanceGate({
  params,
  title,
  allowed = () => true,
  deniedReason = NO_FINANCE,
  children,
}: {
  params: Promise<{ camp: string }>;
  title: string;
  allowed?: (ctx: FinanceCtx) => boolean;
  deniedReason?: string;
  children: (ctx: FinanceCtx) => ReactNode;
}) {
  const { camp: slug } = await params;
  const resolution = await resolveCamp(slug);
  if (!resolution.ok) return <TenantDenied resolution={resolution} />;
  const c = resolution.ctx;
  const base = `/c/${c.camp.slug}`;
  const ctx: FinanceCtx = {
    ...c,
    base,
    campId: c.camp.campId,
    timeZone: c.camp.timeZone,
    isFull: hasRole(c.access, "finance_officer") || can(c.access, "admin.access"),
    isAdmin: can(c.access, "admin.access"),
    canBilling: can(c.access, "billing.manage"),
  };
  const denied = (reason: string) => (
    <>
      <PageHeader title={title} />
      <PermissionDenied reason={reason} backHref={`${base}/home`} backLabel="Go to Home" />
    </>
  );
  if (!sectionById("finance").allowed(c.access)) return denied(deniedReason);
  if (!c.camp.features.includes("finance")) {
    return (
      <>
        <PageHeader title={title} />
        <PlanGate feature="finance" featureName="Finance" features={c.camp.features} isAdmin={ctx.canBilling} billingHref={`${base}/admin`}>
          {null}
        </PlanGate>
      </>
    );
  }
  if (!allowed(ctx)) return denied(deniedReason);
  return <>{children(ctx)}</>;
}
