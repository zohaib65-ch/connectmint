import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { getRequestDetail } from "@/features/maintenance/api";
import { MaintenanceGate } from "@/features/maintenance/components/MaintenanceGate";
import { RequestDetail } from "@/features/maintenance/components/RequestDetail";

export const metadata: Metadata = { title: "Maintenance request" };

const DENIED = "You can only open maintenance requests from your household or assigned to you.";

type Params = Promise<{ camp: string; requestId: string }>;

/** MNT-03 Request detail, thread and timeline. The API's projection decides what each role sees. */
export default function RequestPage({ params, searchParams }: { params: Params; searchParams: Promise<{ tab?: string }> }) {
  return (
    <MaintenanceGate
      params={params}
      title="Maintenance request"
      allowed={(c) => c.isResident || c.isCrew || c.canManage}
      deniedReason={DENIED}
    >
      {async (ctx) => {
        const [{ requestId }, sp] = await Promise.all([params, searchParams]);
        const res = await getRequestDetail(ctx.camp.campId, requestId);
        const back = ctx.canManage
          ? { label: "Maintenance console", href: `${ctx.base}/maintenance/console` }
          : ctx.isCrew && !ctx.isResident
            ? { label: "My jobs", href: `${ctx.base}/crew` }
            : { label: "Maintenance requests", href: `${ctx.base}/maintenance` };
        if (!res.ok) {
          return (
            <>
              <PageHeader title="Maintenance request" breadcrumbs={[back, { label: "Request" }]} />
              {res.problem.status === 403 || res.problem.status === 404 ? (
                <PermissionDenied reason={DENIED} backHref={back.href} backLabel={`Go to ${back.label}`} />
              ) : (
                <ErrorState title="We couldn't load this request" description="Try again in a moment." requestId={res.problem.requestId} />
              )}
            </>
          );
        }
        const d = res.data;
        const tab = sp.tab === "notes" || sp.tab === "timeline" ? sp.tab : "messages";
        return (
          <>
            <OfflineBanner />
            <PageHeader title={`${d.request.reference}: ${d.request.category.name}`} breadcrumbs={[back, { label: d.request.reference }]} />
            <RequestDetail
              campId={ctx.camp.campId}
              base={ctx.base}
              timeZone={ctx.camp.timeZone}
              meId={ctx.me.id}
              tab={tab}
              request={d.request}
              messages={d.messages}
              internal={d.internal}
              timeline={d.timeline}
              crew={d.crew}
            />
          </>
        );
      }}
    </MaintenanceGate>
  );
}
