import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ProblemView } from "@/features/common/ProblemView";
import { dateParam, type SP } from "@/features/common/params";
import { getFacilityWeek } from "@/features/facilities/api";
import { FacilityDetail } from "@/features/facilities/components/FacilityDetail";
import { facilityStatusBadge, mondayOf } from "@/features/facilities/labels";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Facility" };

type Params = Promise<{ camp: string; facilityId: string }>;

/** FAC-02 Facility detail and booking calendar. `?week=` is any date in the week to show. */
export default function FacilityPage({ params, searchParams }: { params: Params; searchParams: Promise<SP> }) {
  return (
    <SectionGate params={params} section="facilities">
      {async (ctx) => {
        const [{ facilityId }, sp] = await Promise.all([params, searchParams]);
        const base = `/c/${ctx.camp.slug}`;
        const today = localDateInZone(new Date(), ctx.camp.timeZone);
        const monday = mondayOf(dateParam(sp.week) ?? today);
        const res = await getFacilityWeek(ctx.camp.campId, facilityId, monday);
        const crumbs = [{ label: "Facilities", href: `${base}/facilities` }];
        if (!res.ok)
          return (
            <ProblemView
              ctx={ctx}
              problem={res.problem}
              title="Facility"
              breadcrumbs={crumbs}
              feature="facilities"
              featureName="Facilities"
              denied="Facilities are for residents and camp managers. Ask your camp admin if you need access."
              notFound="This facility isn't available. It may have been removed, or you don't have access."
              errorTitle="We couldn't load this facility's calendar. Try again in a moment."
              backHref={`${base}/facilities`}
              backLabel="Back to facilities"
            />
          );
        const f = res.data.facility;
        const badge = facilityStatusBadge[f.status];
        return (
          <>
            <PageHeader
              title={f.name}
              breadcrumbs={[...crumbs, { label: f.name }]}
              actions={
                <>
                  <StatusBadge status={badge.status} label={badge.label} />
                  {f.canManage ? <ButtonLink href={`${base}/facilities/manage?tab=facilities&facility=${f.id}`} variant="outline">Edit facility</ButtonLink> : null}
                </>
              }
            />
            <FacilityDetail ctx={{ campId: ctx.camp.campId, base, timeZone: ctx.camp.timeZone, today, monday }} facility={f} availability={res.data.availability} />
          </>
        );
      }}
    </SectionGate>
  );
}
