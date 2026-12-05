import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { PlanGate } from "@/components/shared/gating/PlanGate";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { getCommitteeDirectory } from "@/features/committees/api";
import { getEvents } from "@/features/events/api";
import { getFinanceContext, getReconciliation, getReports, getTrends } from "@/features/finance/api";
import { OnlineGuard, type ExportScopeOption } from "@/features/finance/components/dashboard/common";
import { FinanceGate } from "@/features/finance/components/dashboard/FinanceGate";
import { ProblemState } from "@/features/finance/components/dashboard/ProblemState";
import { BudgetVsActualView, TrendsView } from "@/features/finance/components/reports/Charts";
import { Closeout } from "@/features/finance/components/reports/Closeout";
import { ReportsHeader } from "@/features/finance/components/reports/ReportsHeader";
import type { Problem } from "@/lib/api/problem";
import type { ReconciliationScope } from "@/lib/api/domains/finance/types";

export const metadata: Metadata = { title: "Reports" };

const DENIED = "You don't have access to finance reports.";
const ERROR = "We couldn't build this report. Try again.";
const TABS = [
  { id: "budget", label: "Budget vs actual" },
  { id: "closeout", label: "Closeout" },
  { id: "trends", label: "Trends" },
] as const;
type Tab = (typeof TABS)[number]["id"];
type Search = Promise<{ fy?: string; tab?: string; groupBy?: string; scope?: string; scopeId?: string }>;

const SCOPES: ReconciliationScope[] = ["camp", "committee", "event"];

/** FIN-11 Reports and closeout reconciliation (FIN, ADM, CCH own committee). Advanced trends need Premium. */
export default function ReportsPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Search }) {
  return (
    <FinanceGate params={params} title="Reports" deniedReason={DENIED}>
      {async (ctx) => {
        const sp = await searchParams;
        const fail = (problem: Problem) => (
          <>
            <PageHeader title="Reports" />
            <ProblemState ctx={ctx} problem={problem} denied={DENIED} error={ERROR} />
          </>
        );
        const base = await getFinanceContext(ctx.campId);
        if (!base.ok) return fail(base.problem);
        const { fiscalYears, limits } = base.data;
        const fy = fiscalYears.find((y) => y.id === sp.fy) ?? fiscalYears.find((y) => y.status === "open") ?? fiscalYears[0];
        if (!fy) return fail({ status: 404, code: "not_found", title: "Not found" });
        const own = limits.requestScopes.map((s) => s.committee);
        const committeeId = ctx.isFull ? undefined : own[0]?.id;
        if (!ctx.isFull && !committeeId) return fail({ status: 403, code: "out_of_scope", title: "Forbidden" });

        const scope = SCOPES.includes(sp.scope as ReconciliationScope) ? (sp.scope as ReconciliationScope) : undefined;
        const tab: Tab = TABS.some((t) => t.id === sp.tab) ? (sp.tab as Tab) : scope ? "closeout" : "budget";
        const advanced = ctx.camp.features.includes("reports.advanced");
        const href = (t: Tab) => {
          const q = new URLSearchParams({ fy: fy.id, tab: t });
          if (t === "closeout" && scope) {
            q.set("scope", scope);
            if (sp.scopeId) q.set("scopeId", sp.scopeId);
          }
          return `${ctx.base}/finance/reports?${q.toString()}`;
        };
        const exportOptions: ExportScopeOption[] = [
          { value: "bva", label: "Budget vs actual", kind: "budget_vs_actual", ...(committeeId ? { committeeId } : {}) },
        ];

        let body: React.ReactNode;
        if (tab === "budget") {
          const groupBy = !ctx.isFull || sp.groupBy === "category" ? "category" : "committee";
          const res = await getReports(ctx.campId, { fiscalYearId: fy.id, committeeId, groupBy });
          if (!res.ok) return fail(res.problem);
          body = <BudgetVsActualView data={res.data.budget} year={fy.name} groupBy={groupBy} canGroup={ctx.isFull} />;
        } else if (tab === "closeout") {
          const [committeesRes, eventsRes, recRes] = await Promise.all([
            ctx.isFull ? getCommitteeDirectory(ctx.campId, { limit: 100 }) : Promise.resolve(null),
            getEvents(ctx.campId, { scope: "managing", limit: 50 }),
            scope && (scope === "camp" || sp.scopeId)
              ? getReconciliation(ctx.campId, { fiscalYearId: fy.id, scope, scopeId: scope === "camp" ? undefined : sp.scopeId })
              : Promise.resolve(null),
          ]);
          if (recRes && !recRes.ok) return fail(recRes.problem);
          const committees = committeesRes?.ok ? committeesRes.data.items.map((c) => ({ id: c.id, name: c.name })) : own;
          const events = eventsRes.ok ? eventsRes.data.items.map((e) => ({ id: e.id, name: e.title })) : [];
          const rec = recRes?.ok ? recRes.data : null;
          if (rec && scope === "event" && sp.scopeId && !events.some((e) => e.id === sp.scopeId)) events.unshift({ id: sp.scopeId, name: rec.scope.label });
          if (rec)
            exportOptions.push({
              value: "rec",
              label: `Reconciliation: ${rec.scope.label}`,
              kind: "reconciliation",
              scope: rec.scope.type,
              ...(rec.scope.id ? { scopeId: rec.scope.id } : {}),
              ...(committeeId ? { committeeId } : {}),
            });
          body = (
            <Closeout
              campId={ctx.campId}
              base={ctx.base}
              timeZone={ctx.timeZone}
              fiscalYearId={fy.id}
              yearName={fy.name}
              scopes={ctx.isFull ? SCOPES : ["committee", "event"]}
              committees={committees}
              events={events}
              scope={scope}
              scopeId={sp.scopeId}
              reconciliation={rec}
              canSignOff={ctx.isFull}
            />
          );
        } else if (!advanced) {
          body = (
            <PlanGate
              feature="reports.advanced"
              featureName="Spending trends"
              features={ctx.camp.features}
              isAdmin={ctx.canBilling}
              billingHref={`${ctx.base}/admin`}
            >
              {null}
            </PlanGate>
          );
        } else {
          const res = await getTrends(ctx.campId, { fiscalYearId: fy.id, committeeId });
          if (!res.ok) return fail(res.problem);
          body = <TrendsView data={res.data} currency={fy.baseCurrency} />;
        }
        if (advanced) exportOptions.push({ value: "trends", label: "Trends", kind: "trends", ...(committeeId ? { committeeId } : {}) });

        return (
          <>
            <OfflineBanner />
            <OnlineGuard message="Connect to run reports.">
              <ReportsHeader campId={ctx.campId} years={fiscalYears} fiscalYear={fy} exportOptions={exportOptions} />
              <div className="flex flex-col gap-4">
                <NavTabs label="Report" active={tab} tabs={TABS.map((t) => ({ id: t.id, label: t.label, href: href(t.id) }))} scroll={false} />
                {body}
              </div>
            </OnlineGuard>
          </>
        );
      }}
    </FinanceGate>
  );
}
