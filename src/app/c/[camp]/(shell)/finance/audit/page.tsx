import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import type { AuditEntityType, AuditQuery } from "@/lib/api/domains/finance/types";
import { getAudit, getAuditEntry, getFinanceContext, PAGE_SIZE } from "@/features/finance/api";
import { CFinanceGate, CProblem } from "@/features/finance/components/CGate";
import { AuditEntryDialog, AuditHeaderActions, AuditTable } from "@/features/finance/components/audit/AuditHistory";
import { auditEntityLabels } from "@/features/finance/labels";

export const metadata: Metadata = { title: "Audit history" };

const DENIED = "Only finance officers and camp admins can see finance audit history.";
const ISO = /^\d{4}-\d{2}-\d{2}$/;
type Search = Promise<Record<string, string | undefined>>;

/** FIN-10 Finance audit history and reversals (FIN/ADM). */
export default function AuditPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Search }) {
  return (
    <CFinanceGate params={params}>
      {async (ctx) => {
        if (!ctx.full)
          return (
            <>
              <PageHeader title="Audit history" />
              <PermissionDenied reason={DENIED} backHref={`${ctx.base}/finance`} backLabel="Back to Finance" />
            </>
          );
        const sp = await searchParams;
        const page = Math.max(1, Math.trunc(Number(sp.page)) || 1);
        const fin = await getFinanceContext(ctx.campId);
        if (!fin.ok) return <CProblem ctx={ctx} title="Audit history" problem={fin.problem} denied={DENIED} error="We couldn't load audit history. Try again." />;
        const years = fin.data.fiscalYears;
        const year = years.find((y) => y.id === sp.fy) ?? years.find((y) => y.status === "open") ?? years[0];
        const filters = {
          ...(sp.entityType && sp.entityType in auditEntityLabels ? { entityType: sp.entityType as AuditEntityType } : {}),
          ...(sp.entityId ? { entityId: sp.entityId } : {}),
          ...(sp.actorId ? { actorId: sp.actorId } : {}),
          ...(sp.action ? { action: sp.action } : {}),
          ...(sp.from && ISO.test(sp.from) ? { from: sp.from } : {}),
          ...(sp.to && ISO.test(sp.to) ? { to: sp.to } : {}),
        };
        const query: AuditQuery = {
          // Links from other screens (entityId) search every year; otherwise the selected year.
          ...(year && !filters.entityId ? { fiscalYearId: year.id } : {}),
          ...filters,
          cursor: page > 1 ? String((page - 1) * PAGE_SIZE) : null,
        };
        const [res, entry] = await Promise.all([getAudit(ctx.campId, query), sp.entry ? getAuditEntry(ctx.campId, sp.entry) : Promise.resolve(null)]);
        if (!res.ok) return <CProblem ctx={ctx} title="Audit history" problem={res.problem} denied={DENIED} error="We couldn't load audit history. Try again." />;
        const view = { campId: ctx.campId, base: ctx.base, timeZone: ctx.timeZone, fiscalYearId: year?.id ?? "" };
        const actors = [...new Map(res.data.items.map((e) => [e.actor.id, e.actor.name])).entries()].map(([value, label]) => ({ value, label }));
        return (
          <div className="w-full">
            <OfflineBanner />
            <PageHeader
              title="Audit history"
              description="Every finance change, kept permanently. Mistakes are undone with a linked reversal."
              actions={<AuditHeaderActions ctx={view} actors={actors} years={years} />}
            />
            <AuditTable
              ctx={view}
              rows={res.data.items}
              page={page}
              pageSize={PAGE_SIZE}
              hasMore={Boolean(res.data.nextCursor)}
              filtered={Object.keys(filters).length > 0}
              yearName={year?.name ?? "this year"}
            />
            <AuditEntryDialog ctx={view} detail={entry ? (entry.ok ? { ok: true, entry: entry.data } : { ok: false, problem: entry.problem }) : null} />
          </div>
        );
      }}
    </CFinanceGate>
  );
}
