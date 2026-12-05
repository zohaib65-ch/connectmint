import type { ReactNode } from "react";
import { PageHeader, type Crumb } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { PlanGate } from "@/components/shared/gating/PlanGate";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import type { Problem } from "@/lib/api/problem";
import { can } from "@/lib/permissions/access";
import type { CampContext } from "@/lib/tenant/resolve";
import { BRetryError } from "./BClient";

export type BFinanceCtx = CampContext & {
  base: string;
  campId: string;
  timeZone: string;
  /** Finance officer or camp admin (FIN/ADM). */
  full: boolean;
};

/** Group B gate: tenant, role and plan through SectionGate (Starter camps get PlanGate), plus FIN/ADM detection. */
export function BFinanceGate({ params, children }: { params: Promise<{ camp: string }>; children: (ctx: BFinanceCtx) => ReactNode }) {
  return (
    <SectionGate params={params} section="finance">
      {(c) =>
        children({
          ...c,
          base: `/c/${c.camp.slug}`,
          campId: c.camp.campId,
          timeZone: c.camp.timeZone,
          full: c.access.roles.some((r) => r.role === "finance_officer") || can(c.access, "admin.access"),
        })
      }
    </SectionGate>
  );
}

/** A failed loader: 403/404 denied with the screen's copy, 423 PlanGate, otherwise the error with "Try again". */
export function BProblem({
  ctx,
  problem,
  title,
  breadcrumbs,
  denied,
  errorTitle,
  errorDescription,
  backHref,
  backLabel,
}: {
  ctx: BFinanceCtx;
  problem: Problem;
  title: string;
  breadcrumbs?: Crumb[];
  denied: string;
  errorTitle: string;
  errorDescription?: string;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <>
      <PageHeader title={title} breadcrumbs={breadcrumbs} />
      {problem.status === 403 || problem.status === 404 ? (
        <PermissionDenied reason={denied} backHref={backHref ?? `${ctx.base}/home`} backLabel={backLabel ?? "Go to Home"} />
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
        <BRetryError title={errorTitle} description={errorDescription} requestId={problem.requestId} />
      )}
    </>
  );
}
