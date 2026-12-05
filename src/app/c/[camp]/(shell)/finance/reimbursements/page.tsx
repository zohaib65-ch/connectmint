import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { ButtonLink } from "@/components/shared/ButtonLink";
import type { ReimbursementFilter } from "@/lib/api/domains/finance/types";
import { getFinanceContext, getReimbursements, PAGE_SIZE } from "@/features/finance/api";
import { BOffline } from "@/features/finance/components/BClient";
import { BFinanceGate, BProblem } from "@/features/finance/components/BGate";
import { ReimbursementList } from "@/features/finance/components/reimbursements/ReimbursementList";
import { reimbursementFilterLabels } from "@/features/finance/labels";

export const metadata: Metadata = { title: "Reimbursements" };

const DENIED = "You don't have access to reimbursements.";

type Search = Promise<{ status?: string; committeeId?: string; page?: string }>;

/** FIN-09 Reimbursements: own for everyone, all for FIN/ADM; "Ready to pay" with Record payment for FIN/ADM. */
export default function ReimbursementsPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Search }) {
  return (
    <BFinanceGate params={params}>
      {async (ctx) => {
        const sp = await searchParams;
        const tabs: ReimbursementFilter[] = ctx.full
          ? ["awaiting_approval", "ready_to_pay", "paid", "all"]
          : ["awaiting_approval", "paid", "all"];
        const fallback: ReimbursementFilter = ctx.full ? "ready_to_pay" : "all";
        const tab = (tabs.includes(sp.status as ReimbursementFilter) ? sp.status : fallback) as ReimbursementFilter;
        const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
        const committeeId = sp.committeeId || undefined;
        const [res, counts, fctx] = await Promise.all([
          getReimbursements(ctx.campId, { status: tab, committeeId, cursor: page > 1 ? String((page - 1) * PAGE_SIZE) : null }),
          Promise.all(tabs.map((t) => (t === tab ? null : getReimbursements(ctx.campId, { status: t, committeeId, limit: 1 })))),
          getFinanceContext(ctx.campId),
        ]);
        if (!res.ok)
          return (
            <BProblem
              ctx={ctx}
              problem={res.problem}
              title="Reimbursements"
              denied={DENIED}
              errorTitle="We couldn't load reimbursements"
              errorDescription="Try again."
            />
          );
        const canRequest = fctx.ok && fctx.data.limits.canRequest;
        const committees = fctx.ok
          ? ctx.full
            ? [...new Map(res.data.items.map((r) => [r.committee.id, r.committee])).values()]
            : fctx.data.limits.requestScopes.map((s) => s.committee)
          : [];
        const newButton = canRequest ? (
          <ButtonLink href={`${ctx.base}/finance/requests/new?type=reimbursement`} className="h-11 w-full sm:w-auto">
            New reimbursement
          </ButtonLink>
        ) : undefined;
        return (
          <div className="w-full">
            <BOffline message="You're offline. Connect to see reimbursements." />
            <PageHeader title="Reimbursements" description="Track reimbursements from submission to payment." actions={newButton} />
            <ReimbursementList
              campId={ctx.campId}
              base={ctx.base}
              timeZone={ctx.timeZone}
              tab={tab}
              tabs={tabs.map((t, i) => {
                const c = counts[i];
                return {
                  id: t,
                  label: reimbursementFilterLabels[t],
                  count: t === tab ? res.data.total : c && c.ok ? c.data.total : undefined,
                };
              })}
              rows={res.data.items}
              page={page}
              pageSize={PAGE_SIZE}
              total={res.data.total}
              full={ctx.full}
              canRequest={canRequest}
              filtered={!!committeeId}
              committees={committees}
            />
          </div>
        );
      }}
    </BFinanceGate>
  );
}
