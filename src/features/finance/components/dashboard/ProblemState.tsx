import { PlanGate } from "@/components/shared/gating/PlanGate";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import type { Problem } from "@/lib/api/problem";
import { RetryError } from "./common";
import type { FinanceCtx } from "./FinanceGate";

/** Failed finance load: 403 → PermissionDenied with the screen's copy, 423 → PlanGate, else ErrorState with retry. */
export function ProblemState({ ctx, problem, denied, error }: { ctx: FinanceCtx; problem: Problem; denied: string; error: string }) {
  if (problem.status === 403 || problem.status === 404)
    return <PermissionDenied reason={denied} backHref={`${ctx.base}/home`} backLabel="Go to Home" />;
  if (problem.status === 423) {
    const advanced = (problem as { current?: { feature?: string } }).current?.feature === "reports.advanced";
    return (
      <PlanGate
        feature={advanced ? "reports.advanced" : "finance"}
        featureName={advanced ? "Advanced reports" : "Finance"}
        features={ctx.camp.features.filter((f) => f !== (advanced ? "reports.advanced" : "finance"))}
        isAdmin={ctx.canBilling}
        billingHref={`${ctx.base}/admin`}
      >
        {null}
      </PlanGate>
    );
  }
  return <RetryError title={error} requestId={problem.requestId} />;
}
