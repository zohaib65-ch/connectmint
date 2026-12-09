import { PageHeader, type Crumb } from "@/components/layout/PageHeader";
import { PlanGate } from "@/components/shared/gating/PlanGate";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import type { FeatureKey } from "@/lib/entitlements/plans";
import type { Problem } from "@/lib/api/problem";
import { can } from "@/lib/permissions/access";
import type { CampContext } from "@/lib/tenant/resolve";
import { RetryError } from "./client";

/**
 * A failed page load: 403 shows the server's reason (or the screen's denial copy), 404 the screen's neutral copy
 * (never revealing whether the record exists), 423 PlanGate, anything else ErrorState with the request id.
 */
export function ProblemView({
  ctx,
  problem,
  title,
  breadcrumbs,
  feature,
  featureName,
  denied,
  notFound,
  errorTitle,
  backHref,
  backLabel,
}: {
  ctx: CampContext;
  problem: Problem;
  title: string;
  breadcrumbs?: Crumb[];
  feature: FeatureKey;
  featureName: string;
  denied: string;
  /** Neutral copy for 404 (another camp, no access, withdrawn). */
  notFound?: string;
  errorTitle: string;
  backHref?: string;
  backLabel?: string;
}) {
  const base = `/c/${ctx.camp.slug}`;
  const back = { backHref: backHref ?? `${base}/home`, backLabel: backLabel ?? "Go to Home" };
  return (
    <>
      <PageHeader title={title} breadcrumbs={breadcrumbs} />
      {problem.status === 403 ? (
        <PermissionDenied reason={problem.code === "forbidden" ? denied : (problem.detail ?? denied)} {...back} />
      ) : problem.status === 404 ? (
        notFound ? <PermissionDenied reason={notFound} {...back} /> : <PermissionDenied variant="tenant" {...back} />
      ) : problem.status === 423 ? (
        <PlanGate feature={feature} featureName={featureName} features={ctx.camp.features} isAdmin={can(ctx.access, "billing.manage")} billingHref={`${base}/admin`}>
          {null}
        </PlanGate>
      ) : (
        <RetryError title={errorTitle} requestId={problem.requestId} />
      )}
    </>
  );
}
