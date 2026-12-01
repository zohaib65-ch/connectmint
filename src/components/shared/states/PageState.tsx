import type { ReactNode } from "react";
import type { Result } from "@/lib/api/problem";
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
export function PageState<T>({ result, isEmpty, empty, children, plan }: PageStateProps<T>) {
  if (result.ok) return <>{isEmpty?.(result.data) ? empty : children(result.data)}</>;
  const { problem } = result;
  if (problem.status === 403) return <PermissionDenied reason={problem.detail} />;
  if (problem.status === 404) return <PermissionDenied variant="tenant" />;
  if (problem.status === 423 && plan) {
    return (
      <PlanGate
        feature={(problem as { feature?: string }).feature as never}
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
