import type { Metadata } from "next";
import { SpendingLimitNote } from "@/features/finance/components/shared/SpendingLimitNote";
import { PageHeader } from "@/components/layout/PageHeader";
import { AskAssistantLink } from "@/features/ai";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { getDashboard, getFinanceContext } from "@/features/finance/api";
import { OnlineGuard, type ExportScopeOption } from "@/features/finance/components/dashboard/common";
import { Dashboard } from "@/features/finance/components/dashboard/Dashboard";
import { FinanceGate, NO_FINANCE } from "@/features/finance/components/dashboard/FinanceGate";
import { ProblemState } from "@/features/finance/components/dashboard/ProblemState";
import { blockedReason } from "@/lib/permissions/access";

export const metadata: Metadata = { title: "Budget" };

const ERROR = "We couldn't load the budget. Check your connection and try again.";
type Search = Promise<{ fy?: string; committeeId?: string }>;

/** FIN-01 Budget dashboard (FIN, ADM, CCH own committee, COO with finance.view). */
export default function FinanceDashboardPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Search }) {
  return (
    <FinanceGate params={params} title="Budget">
      {async (ctx) => {
        const sp = await searchParams;
        const fail = (problem: Parameters<typeof ProblemState>[0]["problem"]) => (
          <>
            <PageHeader title="Budget" />
            <ProblemState ctx={ctx} problem={problem} denied={NO_FINANCE} error={ERROR} />
          </>
        );
        const base = await getFinanceContext(ctx.campId);
        if (!base.ok) return fail(base.problem);
        const { fiscalYears, limits } = base.data;
        const fy = fiscalYears.find((y) => y.id === sp.fy) ?? fiscalYears.find((y) => y.status === "open") ?? fiscalYears[0];
        // CCH and COO read one committee: the one in the URL when it is theirs, else their first.
        const scopes = limits.requestScopes.map((s) => s.committee);
        const committeeId = ctx.isFull ? undefined : (scopes.find((c) => c.id === sp.committeeId) ?? scopes[0])?.id;
        if (!ctx.isFull && !committeeId) return fail({ status: 403, code: "out_of_scope", title: "Forbidden" });
        const res = await getDashboard(ctx.campId, { fiscalYearId: fy?.id, committeeId });
        if (!res.ok) return fail(res.problem);
        const { summary, approvals } = res.data;
        const canRequest = limits.requestScopes.length > 0 || !!limits.spendingLimit;
        const blocked = blockedReason(ctx.access, "finance.request");
        const committeeName = scopes.find((c) => c.id === committeeId)?.name;
        const exportOptions: ExportScopeOption[] | null = ctx.isFull
          ? [
              { value: "camp", label: "Whole camp summary", kind: "summary" },
              ...[...new Map(summary.rows.map((r) => [r.committee.id, r.committee.name])).entries()].map(([id, name]) => ({
                value: `c:${id}`,
                label: `${name} summary`,
                kind: "summary" as const,
                committeeId: id,
              })),
            ]
          : committeeId
            ? [{ value: `c:${committeeId}`, label: `${committeeName ?? "Committee"} summary`, kind: "summary", committeeId }]
            : null;
        return (
          <>
            <OfflineBanner />
            <OnlineGuard message="Budgets need a connection so the figures are current. Reconnect to view them.">
              {limits.spendingLimit ? <SpendingLimitNote limit={limits.spendingLimit} className="mb-4" /> : null}
              {ctx.camp.features.includes("ai") ? (
                <div className="mb-4">
                  <AskAssistantLink href={`${ctx.base}/assistant/finance-assistant`} label="Ask the Finance Assistant" />
                </div>
              ) : null}
              <Dashboard
                campId={ctx.campId}
                base={ctx.base}
                timeZone={ctx.timeZone}
                years={fiscalYears}
                fiscalYear={summary.fiscalYear}
                summary={summary}
                approvals={approvals}
                isFull={ctx.isFull}
                committeeId={committeeId}
                request={{
                  show: canRequest,
                  disabledReason: blocked ?? (!limits.canRequest ? "There's no open fiscal year for new requests." : undefined),
                }}
                exportOptions={exportOptions}
              />
            </OnlineGuard>
          </>
        );
      }}
    </FinanceGate>
  );
}
