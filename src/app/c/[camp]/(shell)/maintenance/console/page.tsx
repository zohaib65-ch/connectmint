import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import type { Priority, RequestQueue, Urgency } from "@/lib/api/domains/maintenance/types";
import { can } from "@/lib/permissions/access";
import { getConsole, PAGE_SIZE } from "@/features/maintenance/api";
import { Console, FILTER_KEYS, QUEUES } from "@/features/maintenance/components/Console";
import { MaintenanceGate } from "@/features/maintenance/components/MaintenanceGate";

export const metadata: Metadata = { title: "Maintenance console" };

const DENIED = "The maintenance console is for camp admins and maintenance coordinators.";
type Search = Promise<Record<string, string | undefined>>;

/** MNT-04 Coordinator console (ADM, COO with maintenance.manage). Queue, filters, sort and page live in the URL. */
export default function ConsolePage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Search }) {
  return (
    <MaintenanceGate params={params} title="Maintenance console" allowed={(c) => c.canManage} deniedReason={DENIED}>
      {async (ctx) => {
        const sp = await searchParams;
        const queue = (QUEUES.some((q) => q.id === sp.queue) ? sp.queue : "unassigned") as RequestQueue;
        const page = Math.max(1, Number(sp.page) || 1);
        const res = await getConsole(ctx.camp.campId, {
          scope: "all",
          queue,
          q: sp.q,
          categoryId: sp.categoryId,
          urgency: sp.urgency as Urgency | undefined,
          priority: sp.priority as Priority | undefined,
          assigneeId: sp.assigneeId,
          locationType: sp.locationType === "house" || sp.locationType === "common" ? sp.locationType : undefined,
          areaId: sp.areaId,
          from: sp.from,
          to: sp.to,
          sort: sp.sort,
          cursor: String((page - 1) * PAGE_SIZE),
        });
        const header = (
          <PageHeader
            title="Maintenance console"
            actions={
              <>
                <ButtonLink href={`${ctx.base}/maintenance/reports`} variant="outline" className="h-11">
                  Reports
                </ButtonLink>
                <ButtonLink href={`${ctx.base}/admin/maintenance-routing`} variant="outline" className="h-11">
                  Email routing
                </ButtonLink>
              </>
            }
          />
        );
        if (!res.ok) {
          return (
            <>
              {header}
              {res.problem.status === 403 ? (
                <PermissionDenied reason={DENIED} backHref={`${ctx.base}/home`} backLabel="Go to Home" />
              ) : (
                <ErrorState title="We couldn't load the maintenance queue" description="Try again." requestId={res.problem.requestId} />
              )}
            </>
          );
        }
        const d = res.data;
        return (
          <>
            <OfflineBanner />
            {header}
            <Console
              campId={ctx.camp.campId}
              base={ctx.base}
              timeZone={ctx.camp.timeZone}
              isAdmin={can(ctx.access, "admin.access")}
              queue={queue}
              page={page}
              items={d.page.items}
              total={d.page.total}
              counts={d.page.counts ?? {}}
              summary={d.page.summary ?? { unassigned: 0, overdue: 0, escalated: 0, awaiting: 0 }}
              crew={d.crew}
              categories={d.categories}
              locations={d.locations}
              filtered={Boolean(sp.q) || FILTER_KEYS.some((k) => sp[k])}
            />
          </>
        );
      }}
    </MaintenanceGate>
  );
}
