import type { ReactNode } from "react";
import type { Problem, Result } from "@/lib/api/problem";
import { PlanGate } from "../gating/PlanGate";
import { ErrorState } from "./ErrorState";
import { PermissionDenied } from "./PermissionDenied";

export type PageStateProps<T> = {
  result: Result<T>;
  isEmpty?: (data: T) => boolean;
  empty?: ReactNode;
  children: (data: T) => ReactNode;
  /** Needed to render PlanGate for 423 plan_locked responses. */
  plan?: { featureName: string; features: readonly string[]; isAdmin: boolean; billingHref: string };
};

/**
 * One switch for a server-loaded section: success, empty, permission denied (401 is redirected earlier),
 * not found (rendered as denied so other camps' records stay invisible), plan locked and server error.
 * Loading comes from the route's loading.tsx / Suspense fallback; offline from OfflineBanner.
 */
/** The locked feature travels in `current.feature` (mock and API); older mocks put it at the top level. */
function problemFeature(problem: Problem) {
  const top = (problem as { feature?: unknown }).feature;
  const nested = (problem.current as { feature?: unknown } | undefined)?.feature;
  const value = typeof nested === "string" ? nested : top;
  return typeof value === "string" ? value : undefined;
}

export function PageState<T>({ result, isEmpty, empty, children, plan }: PageStateProps<T>) {
  if (result.ok) return <>{isEmpty?.(result.data) ? empty : children(result.data)}</>;
  const { problem } = result;
  if (problem.status === 403) return <PermissionDenied reason={problem.detail} />;
  if (problem.status === 404) return <PermissionDenied variant="tenant" />;
  if (problem.status === 423 && problem.code === "tenant_suspended") {
    return <ErrorState title="This camp is suspended" description={problem.detail ?? "Changes are paused until the camp is restored."} />;
  }
  const feature = problemFeature(problem);
  if (problem.status === 423 && plan && feature) {
    return (
      <PlanGate
        feature={feature as never}
        featureName={plan.featureName}
        features={plan.features}
        isAdmin={plan.isAdmin}
        billingHref={plan.billingHref}
      >
        {null}
      </PlanGate>
    );
  }
  return <ErrorState requestId={problem.requestId} description={problem.detail ? `${problem.detail} Try again in a moment.` : undefined} />;
}
