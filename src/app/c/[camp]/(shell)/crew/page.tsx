import { mainSideGrid } from "@/components/shared/layout-classes";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import type { RequestQueue } from "@/lib/api/domains/maintenance/types";
import { getRequests } from "@/features/maintenance/api";
import { LinkTabs } from "@/features/maintenance/components/common";
import { CrewJobs } from "@/features/maintenance/components/CrewJobs";
import { MaintenanceGate } from "@/features/maintenance/components/MaintenanceGate";

export const metadata: Metadata = { title: "My jobs" };

const DENIED = "The crew dashboard is only for maintenance crew.";
const TABS: { id: RequestQueue; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "open", label: "Open" },
  { id: "awaiting", label: "Awaiting parts or access" },
  { id: "completed", label: "Completed" },
];

/** MNT-05 Crew dashboard. Crew land here instead of Home (HOME rule 1). */
export default function CrewPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<{ tab?: string }> }) {
  return (
    <MaintenanceGate params={params} title="My jobs" allowed={(c) => c.isCrew} deniedReason={DENIED}>
      {async (ctx) => {
        const sp = await searchParams;
        const queue = (TABS.some((t) => t.id === sp.tab) ? sp.tab : "today") as RequestQueue;
        const res = await getRequests(ctx.camp.campId, { scope: "assigned", queue, limit: 100 });
        const header = <PageHeader title="My jobs" description="Requests assigned to you." />;
        if (!res.ok) {
          return (
            <>
              {header}
              {res.problem.status === 403 ? (
                <PermissionDenied reason={DENIED} backHref={`${ctx.base}/home`} backLabel="Go to Home" />
              ) : (
                <ErrorState title="We couldn't load your jobs" description="Try again." requestId={res.problem.requestId} />
              )}
            </>
          );
        }
        const counts = res.data.counts ?? {};
        const href = (t: string) => `${ctx.base}/crew?tab=${t}`;
        return (
          <>
            <OfflineBanner />
            <div className={mainSideGrid}>
              <div className="flex min-w-0 flex-col gap-4">
                {header}
                <LinkTabs
                  label="Job lists"
                  current={queue}
                  tabs={TABS.map((t) => ({ id: t.id, label: t.label, href: href(t.id), count: counts[t.id] }))}
                />
                <CrewJobs
                  campId={ctx.camp.campId}
                  base={ctx.base}
                  timeZone={ctx.camp.timeZone}
                  meId={ctx.me.id}
                  queue={queue}
                  items={res.data.items}
                />
              </div>
              <aside aria-label="Job counts" className="hidden lg:block">
                <ul className="divide-y rounded-card border bg-card shadow-card">
                  {TABS.map((t) => (
                    <li key={t.id}>
                      <Link href={href(t.id)} className="flex min-h-11 items-center justify-between px-4 py-2 hover:bg-muted">
                        {t.label}
                        <span className="tabular-nums">{counts[t.id] ?? 0}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </aside>
            </div>
          </>
        );
      }}
    </MaintenanceGate>
  );
}
