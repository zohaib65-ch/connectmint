import type { ReactNode } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { PlanGate } from "@/components/shared/gating/PlanGate";
import type { Problem } from "@/lib/api/problem";
import { can } from "@/lib/permissions/access";
import type { CampContext } from "@/lib/tenant/resolve";
import { CRetryError } from "./CShared";

export type FinanceCtx = CampContext & {
  base: string;
  campId: string;
  timeZone: string;
  meId: string;
  /** Finance officer or camp admin (FIN/ADM). */
  full: boolean;
};

/** Group C gate: tenant, role (finance.view or finance.request) and plan via SectionGate, plus FIN/ADM detection. */
export function CFinanceGate({ params, children }: { params: Promise<{ camp: string }>; children: (ctx: FinanceCtx) => ReactNode }) {
  return (
    <SectionGate params={params} section="finance">
      {(c) =>
        children({
          ...c,
          base: `/c/${c.camp.slug}`,
          campId: c.camp.campId,
          timeZone: c.camp.timeZone,
          meId: c.me.id,
          full: c.access.roles.some((r) => r.role === "finance_officer") || can(c.access, "admin.access"),
        })
      }
    </SectionGate>
  );
}

/** Problem → denied / plan locked / error, with a page header, for loaders that failed. */
export function CProblem({
  ctx,
  title,
  problem,
  denied,
  error,
}: {
  ctx: FinanceCtx;
  title: string;
  problem: Problem;
  denied: string;
  error: string;
}) {
  return (
    <>
      <PageHeader title={title} />
      {problem.status === 403 || problem.status === 404 ? (
        <PermissionDenied reason={denied} backHref={`${ctx.base}/home`} backLabel="Go to Home" />
      ) : problem.status === 423 ? (
        <PlanGate
          feature="finance"
          featureName="Finance"
          features={ctx.camp.features}
          isAdmin={can(ctx.access, "billing.manage")}
          billingHref={`${ctx.base}/admin`}
        >
          {null}
        </PlanGate>
      ) : (
        <CRetryError title={error} requestId={problem.requestId} />
      )}
    </>
  );
}
