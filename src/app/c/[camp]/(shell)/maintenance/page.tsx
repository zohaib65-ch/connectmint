import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import type { RequestQueue } from "@/lib/api/domains/maintenance/types";
import { getRequests, PAGE_SIZE } from "@/features/maintenance/api";
import { LinkTabs } from "@/features/maintenance/components/common";
import { MaintenanceGate } from "@/features/maintenance/components/MaintenanceGate";
import { MyRequestsList, NewRequestButton } from "@/features/maintenance/components/MyRequests";

export const metadata: Metadata = { title: "Maintenance requests" };

const DENIED = "Maintenance requests are only visible to the household that made them.";
const TABS: { id: RequestQueue; label: string }[] = [
  { id: "open", label: "Open" },
  { id: "completed", label: "Completed" },
  { id: "cancelled", label: "Cancelled" },
];

type Search = Promise<{ tab?: string; limit?: string }>;

/** MNT-01 My maintenance requests. Crew land on MNT-05; staff and others are denied. */
export default function MaintenancePage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Search }) {
  return (
    <MaintenanceGate params={params} title="Maintenance requests" allowed={() => true} deniedReason={DENIED}>
      {async (ctx) => {
        if (!ctx.isResident) {
          if (ctx.isCrew) redirect(`${ctx.base}/crew`);
          if (ctx.canManage) redirect(`${ctx.base}/maintenance/console`);
          return (
            <>
              <PageHeader title="Maintenance requests" />
              <PermissionDenied reason={DENIED} backHref={`${ctx.base}/home`} backLabel="Go to Home" />
            </>
          );
        }
        const sp = await searchParams;
        const queue = (TABS.some((t) => t.id === sp.tab) ? sp.tab : "open") as RequestQueue;
        const limit = Math.min(Math.max(Number(sp.limit) || PAGE_SIZE, PAGE_SIZE), 200);
        const res = await getRequests(ctx.camp.campId, { scope: "household", queue, limit });
        const href = (q: string, l?: number) => `${ctx.base}/maintenance?tab=${q}${l ? `&limit=${l}` : ""}`;
        return (
          <div className="mx-auto w-full max-w-[960px]">
            <OfflineBanner />
            <PageHeader
              title="Maintenance requests"
              description="Report a problem and follow it until it's fixed."
              actions={
                <span className="flex flex-wrap gap-2">
                  {ctx.canManage ? (
                    <ButtonLink href={`${ctx.base}/maintenance/console`} variant="outline" className="h-11">
                      Maintenance console
                    </ButtonLink>
                  ) : null}
                  <span className="hidden sm:inline-flex">
                    <NewRequestButton base={ctx.base} />
                  </span>
                </span>
              }
            />
            <div className="mb-4 sm:hidden">
              <NewRequestButton base={ctx.base} className="h-11 w-full" />
            </div>
            {res.ok ? (
              <div className="flex flex-col gap-4">
                <LinkTabs
                  label="Request status"
                  current={queue}
                  tabs={TABS.map((t) => ({ id: t.id, label: t.label, href: href(t.id), count: res.data.counts?.[t.id] }))}
                />
                <MyRequestsList
                  items={res.data.items}
                  queue={queue}
                  base={ctx.base}
                  timeZone={ctx.camp.timeZone}
                  moreHref={res.data.nextCursor ? href(queue, limit + PAGE_SIZE) : null}
                />
              </div>
            ) : res.problem.status === 403 ? (
              <PermissionDenied reason={DENIED} backHref={`${ctx.base}/home`} backLabel="Go to Home" />
            ) : (
              <ErrorState
                title="We couldn't load your requests"
                description="Check your connection and try again."
                requestId={res.problem.requestId}
              />
            )}
          </div>
        );
      }}
    </MaintenanceGate>
  );
}
