import type { Metadata } from "next";
import { SpendingLimitNote } from "@/features/finance/components/shared/SpendingLimitNote";
import { PageHeader } from "@/components/layout/PageHeader";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { ApprovalQuery, ApprovalView, RequestType } from "@/lib/api/domains/finance/types";
import { getAllocations, getApprovals, getFinanceContext, PAGE_SIZE } from "@/features/finance/api";
import { ApprovalQueue } from "@/features/finance/components/approvals/ApprovalQueue";
import { BAutoRefresh, BOffline } from "@/features/finance/components/BClient";
import { BFinanceGate, BProblem } from "@/features/finance/components/BGate";
import { toMinorUnits } from "@/features/finance/schemas";

export const metadata: Metadata = { title: "Approvals" };

const DENIED = "You don't approve finance requests in this camp. Ask a camp admin if you think you should.";
const ISO = /^\d{4}-\d{2}-\d{2}$/;

type Search = Promise<Record<string, string | undefined>>;

/** FIN-02 Approval queue: oldest first; decisions happen on FIN-03 only (no bulk approval). */
export default function ApprovalsPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Search }) {
  return (
    <BFinanceGate params={params}>
      {async (ctx) => {
        const sp = await searchParams;
        const fctx = await getFinanceContext(ctx.campId);
        const header = { title: "Approvals", errorTitle: "We couldn't load your approvals", errorDescription: "Try again in a moment." };
        if (!fctx.ok) return <BProblem ctx={ctx} problem={fctx.problem} denied={DENIED} {...header} />;
        if (!fctx.data.limits.canApprove) {
          return (
            <>
              <PageHeader title="Approvals" />
              <PermissionDenied reason={DENIED} backHref={`${ctx.base}/finance`} backLabel="Go to Finance" />
            </>
          );
        }
        const baseCurrency =
          (fctx.data.fiscalYears.find((y) => y.status === "open") ?? fctx.data.fiscalYears[0])?.baseCurrency ?? ctx.camp.currency ?? "AED";
        const views: ApprovalView[] = ctx.full ? ["mine", "pending", "decided"] : ["mine", "decided"];
        const view = (views.includes(sp.view as ApprovalView) ? sp.view : "mine") as ApprovalView;
        const page = Math.max(1, Math.floor(Number(sp.page)) || 1);

        // Filters (validated here; an invalid range shows the field message and is ignored).
        const errors: string[] = [];
        const min = sp.minAmount ? toMinorUnits(sp.minAmount, baseCurrency) : undefined;
        const max = sp.maxAmount ? toMinorUnits(sp.maxAmount, baseCurrency) : undefined;
        if (min === null) errors.push("Enter an amount of 0 or more.");
        if (max === null) errors.push("Enter an amount of 0 or more.");
        const rangeOk = min == null || max == null || max >= min;
        if (!rangeOk) errors.push("The maximum must be at least the minimum.");
        const from = sp.submittedFrom && ISO.test(sp.submittedFrom) ? sp.submittedFrom : undefined;
        const to = sp.submittedTo && ISO.test(sp.submittedTo) ? sp.submittedTo : undefined;
        const datesOk = !from || !to || to >= from;
        if (!datesOk) errors.push("The end date must be on or after the start date.");
        const filters: ApprovalQuery = {
          ...(sp.type === "spending" || sp.type === "reimbursement" ? { type: sp.type as RequestType } : {}),
          ...(sp.committeeId ? { committeeId: sp.committeeId } : {}),
          ...(rangeOk && min != null ? { minAmount: min } : {}),
          ...(rangeOk && max != null ? { maxAmount: max } : {}),
          ...(datesOk && from ? { submittedFrom: from } : {}),
          ...(datesOk && to ? { submittedTo: to } : {}),
        };
        const filtered = Object.keys(filters).length > 0;

        const [res, counts, allocations] = await Promise.all([
          getApprovals(ctx.campId, { ...filters, view, cursor: page > 1 ? String((page - 1) * PAGE_SIZE) : null }),
          Promise.all(views.map((v) => (v === view ? null : getApprovals(ctx.campId, { ...filters, view: v, limit: 1 })))),
          getAllocations(ctx.campId),
        ]);
        if (!res.ok) return <BProblem ctx={ctx} problem={res.problem} denied={DENIED} {...header} />;
        const committees = allocations.ok
          ? [...new Map(allocations.data.summary.rows.map((r) => [r.committee.id, r.committee])).values()].sort((a, b) =>
              a.name.localeCompare(b.name),
            )
          : [];
        const labels: Record<ApprovalView, string> = { mine: "Waiting for me", pending: "All pending", decided: "Decided by me" };
        const tabs = views.map((v, i) => {
          const c = counts[i];
          return { id: v, label: labels[v], count: v === view ? res.data.total : c && c.ok ? c.data.total : undefined };
        });
        return (
          <div className="w-full">
            <BOffline message="You're offline. Approvals need a connection so decisions use the latest figures. Reconnect to see your queue." />
            <BAutoRefresh seconds={60} />
            <PageHeader title="Approvals" description="Requests waiting for a decision, oldest first." />
            {fctx.data.limits.spendingLimit ? <SpendingLimitNote limit={fctx.data.limits.spendingLimit} className="mb-4" /> : null}
            {errors.length ? (
              <Alert variant="destructive" className="mb-4 bg-destructive-soft">
                <AlertDescription className="text-foreground">
                  {[...new Set(errors)].join(" ")} These filters weren&apos;t applied.
                </AlertDescription>
              </Alert>
            ) : null}
            <ApprovalQueue
              base={ctx.base}
              timeZone={ctx.timeZone}
              view={view}
              tabs={tabs}
              rows={res.data.items}
              page={page}
              pageSize={PAGE_SIZE}
              total={res.data.total}
              filtered={filtered}
              baseCurrency={baseCurrency}
              committees={committees}
            />
          </div>
        );
      }}
    </BFinanceGate>
  );
}
