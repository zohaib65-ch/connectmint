import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { apiMode } from "@/lib/api";
import type { DeliveryStatus, DeliveryType } from "@/lib/api/domains/maintenance/types";
import { getRouting } from "@/features/maintenance/api";
import { MaintenanceGate } from "@/features/maintenance/components/MaintenanceGate";
import { Routing, type RoutingTab } from "@/features/maintenance/components/Routing";

export const metadata: Metadata = { title: "Maintenance email routing" };

const DENIED = "Email routing is managed by camp admins and maintenance coordinators.";
const TABS: RoutingTab[] = ["rules", "recipients", "inboxes", "deliveries", "inbound"];

/** MNT-06 Email routing settings and delivery log. Gated by maintenance.manage, not by the admin section. */
export default function RoutingPage({
  params,
  searchParams,
}: {
  params: Promise<{ camp: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  return (
    <MaintenanceGate params={params} title="Maintenance email routing" allowed={(c) => c.canManage} deniedReason={DENIED}>
      {async (ctx) => {
        const sp = await searchParams;
        const tab = (TABS.includes(sp.tab as RoutingTab) ? sp.tab : "rules") as RoutingTab;
        const res = await getRouting(ctx.camp.campId, {
          status: sp.status as DeliveryStatus | undefined,
          type: sp.type as DeliveryType | undefined,
          limit: 100,
        });
        const header = (
          <PageHeader
            title="Maintenance email routing"
            description="Choose which verified recipients and shared inboxes get maintenance emails, and see what was delivered."
            breadcrumbs={[{ label: "Maintenance console", href: `${ctx.base}/maintenance/console` }, { label: "Email routing" }]}
          />
        );
        if (!res.ok) {
          return (
            <>
              {header}
              {res.problem.status === 403 ? (
                <PermissionDenied reason={DENIED} backHref={`${ctx.base}/home`} backLabel="Go to Home" />
              ) : (
                <ErrorState title="We couldn't load email routing" description="Try again." requestId={res.problem.requestId} />
              )}
            </>
          );
        }
        const d = res.data;
        return (
          <>
            <OfflineBanner />
            {header}
            <Routing
              campId={ctx.camp.campId}
              base={ctx.base}
              timeZone={ctx.camp.timeZone}
              tab={tab}
              rules={d.rules}
              recipients={d.recipients}
              inboxes={d.inboxes}
              deliveries={d.deliveries}
              inbound={d.inbound}
              categories={d.categories}
              locations={d.locations}
              mockMode={apiMode === "mock"}
            />
          </>
        );
      }}
    </MaintenanceGate>
  );
}
