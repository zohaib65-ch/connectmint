import type { Metadata } from "next";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { ProblemView } from "@/features/common/ProblemView";
import { dateParam, oneOf, str, type SP } from "@/features/common/params";
import { getFacilitySettings, getManage } from "@/features/facilities/api";
import { FacilitySettings } from "@/features/facilities/components/FacilitySettings";
import { FacilityManage } from "@/features/facilities/components/FacilityManage";
import { localDateInZone } from "@/lib/format/date";
import { can } from "@/lib/permissions/access";

export const metadata: Metadata = { title: "Facility management" };

const DENIED = "Facility management needs the facility management permission. Ask your camp admin.";

/**
 * FAC-04 Facility management. `?tab=approvals|bookings|facilities|blocks`; Bookings filters `?facilityId&status&from&to`.
 * One facility's settings (formerly FAC-05) open inside the Facilities tab: `?tab=facilities&facility=<id>&section=details|hours|rules|equipment`.
 */
export default function FacilityManagePage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<SP> }) {
  return (
    <SectionGate params={params} section="facilities">
      {async (ctx) => {
        const sp = await searchParams;
        const base = `/c/${ctx.camp.slug}`;
        const crumbs = [{ label: "Facilities", href: `${base}/facilities` }, { label: "Facility management" }];
        if (!can(ctx.access, "facility.manage"))
          return (
            <>
              <PageHeader title="Facility management" breadcrumbs={crumbs} />
              <PermissionDenied reason={DENIED} backHref={`${base}/facilities`} backLabel="Back to facilities" />
            </>
          );
        const tab = oneOf(sp.tab, ["approvals", "bookings", "facilities", "blocks"] as const, "approvals");
        const ctxProps = { campId: ctx.camp.campId, base, timeZone: ctx.camp.timeZone, today: localDateInZone(new Date(), ctx.camp.timeZone) };
        const facilityId = tab === "facilities" ? str(sp.facility, 80) : undefined;
        if (facilityId) {
          const listHref = `${base}/facilities/manage?tab=facilities`;
          const fcrumbs = [{ label: "Facilities", href: `${base}/facilities` }, { label: "Facility management", href: listHref }];
          const fr = await getFacilitySettings(ctx.camp.campId, facilityId);
          if (!fr.ok)
            return (
              <ProblemView
                ctx={ctx}
                problem={fr.problem}
                title="Facility settings"
                breadcrumbs={fcrumbs}
                feature="facilities"
                featureName="Facilities"
                denied={DENIED}
                notFound="This facility doesn't exist or was removed."
                errorTitle="We couldn't load this facility's settings. Try again."
                backHref={listHref}
                backLabel="Back to facility management"
              />
            );
          const f = fr.data.facility;
          return (
            <>
              <PageHeader
                title={f.name}
                breadcrumbs={[...fcrumbs, { label: f.name }]}
                actions={f.status !== "inactive" ? <ButtonLink href={`${base}/facilities/${f.id}`} variant="outline">View calendar</ButtonLink> : null}
              />
              <FacilitySettings ctx={ctxProps} tab={oneOf(sp.section, ["details", "hours", "rules", "equipment"] as const, "details")} facility={f} activity={fr.data.activity} />
            </>
          );
        }
        const q = { facilityId: str(sp.facilityId, 80), status: str(sp.status, 30), from: dateParam(sp.from), to: dateParam(sp.to) };
        const res = await getManage(ctx.camp.campId, tab, q);
        if (!res.ok)
          return <ProblemView ctx={ctx} problem={res.problem} title="Facility management" breadcrumbs={crumbs} feature="facilities" featureName="Facilities" denied={DENIED} errorTitle="We couldn't load facility management. Try again." />;
        return (
          <>
            <PageHeader title="Facility management" breadcrumbs={crumbs} />
            <FacilityManage
              ctx={ctxProps}
              tab={tab}
              {...res.data}
              filtered={Boolean(q.facilityId || q.status || q.from || q.to)}
            />
          </>
        );
      }}
    </SectionGate>
  );
}
