import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { getCommitteeDirectory } from "@/features/committees/api";
import { getAllocations, getAudit } from "@/features/finance/api";
import { Allocations } from "@/features/finance/components/allocations/Allocations";
import { OnlineGuard } from "@/features/finance/components/dashboard/common";
import { FinanceGate } from "@/features/finance/components/dashboard/FinanceGate";
import { ProblemState } from "@/features/finance/components/dashboard/ProblemState";
import { formatInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Allocations" };

const DENIED = "Only finance officers and camp admins manage allocations.";
type Search = Promise<{ fy?: string; add?: string; allocationId?: string }>;

/** FIN-06 Allocations and fiscal-year rollover (FIN, ADM). */
export default function AllocationsPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Search }) {
  return (
    <FinanceGate params={params} title="Allocations" allowed={(c) => c.isFull} deniedReason={DENIED}>
      {async (ctx) => {
        const sp = await searchParams;
        const res = await getAllocations(ctx.campId, sp.fy);
        if (!res.ok)
          return (
            <>
              <PageHeader title="Allocations" />
              <ProblemState ctx={ctx} problem={res.problem} denied={DENIED} error="We couldn't load allocations. Try again." />
            </>
          );
        const { fiscalYears, summary } = res.data;
        const fy = summary.fiscalYear;
        const [committeesRes, rolloverRes] = await Promise.all([
          getCommitteeDirectory(ctx.campId, { limit: 100 }),
          fy.status === "open" ? Promise.resolve(null) : getAudit(ctx.campId, { fiscalYearId: fy.id, entityType: "rollover", limit: 1 }),
        ]);
        const fromRows = new Map(summary.rows.map((r) => [r.committee.id, r.committee.name]));
        const committees = committeesRes.ok
          ? committeesRes.data.items.map((c) => ({ id: c.id, name: c.name }))
          : [...fromRows.entries()].map(([id, name]) => ({ id, name }));
        const entry = rolloverRes?.ok ? rolloverRes.data.items.find((e) => e.action === "rollover.completed") : undefined;
        return (
          <>
            <OfflineBanner />
            <OnlineGuard message="Connect to manage allocations.">
              <Allocations
                campId={ctx.campId}
                base={ctx.base}
                years={fiscalYears}
                summary={summary}
                committees={committees}
                rolledOver={entry ? { date: formatInZone(entry.occurredAt, "date", ctx.timeZone), by: entry.actor.name } : undefined}
                openAdd={sp.add === "1"}
                focusId={sp.allocationId}
              />
            </OnlineGuard>
          </>
        );
      }}
    </FinanceGate>
  );
}
