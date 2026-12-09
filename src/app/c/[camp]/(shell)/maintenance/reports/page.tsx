import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { dateParam } from "@/features/common/params";
import { MaintenanceGate } from "@/features/maintenance/components/MaintenanceGate";
import { MaintenanceReports } from "@/features/maintenance/components/MaintenanceReports";
import { getMaintenanceReport } from "@/features/maintenance/reports";
import { addDaysToLocalDate, localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Maintenance reports" };

const DENIED = "Maintenance reports are for camp admins and maintenance coordinators.";

/** MNT-07 Maintenance reports (ADM, COO with maintenance.manage). `?from&to`, default the last 90 days. */
export default function MaintenanceReportsPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  return (
    <MaintenanceGate params={params} title="Maintenance reports" allowed={(c) => c.canManage} deniedReason={DENIED}>
      {async (ctx) => {
        const sp = await searchParams;
        const today = localDateInZone(new Date(), ctx.camp.timeZone);
        const from = dateParam(sp.from) ?? addDaysToLocalDate(today, -89);
        const to = dateParam(sp.to) ?? today;
        const crumbs = [{ label: "Maintenance console", href: `${ctx.base}/maintenance/console` }];
        const res = await getMaintenanceReport(ctx.camp.campId, from, to);
        const header = <PageHeader title="Maintenance reports" breadcrumbs={crumbs} />;
        if (!res.ok) {
          if (res.problem.status === 422)
            return (
              <>
                {header}
                <MaintenanceReports campId={ctx.camp.campId} base={ctx.base} timeZone={ctx.camp.timeZone} report={null} from={from} to={to} rangeError={res.problem.errors?.[0]?.message ?? res.problem.detail} />
              </>
            );
          return (
            <>
              {header}
              {res.problem.status === 403 ? <PermissionDenied reason={DENIED} backHref={`${ctx.base}/home`} backLabel="Go to Home" /> : <ErrorState title="We couldn't build this report" description="Try a shorter date range or try again." requestId={res.problem.requestId} />}
            </>
          );
        }
        return (
          <>
            {header}
            <MaintenanceReports campId={ctx.camp.campId} base={ctx.base} timeZone={ctx.camp.timeZone} report={res.data} from={from} to={to} />
          </>
        );
      }}
    </MaintenanceGate>
  );
}
