import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { ProblemView } from "@/features/common/ProblemView";
import { dateParam, int, oneOf, str, timeParam, type SP } from "@/features/common/params";
import { getFacilities } from "@/features/facilities/api";
import { FacilityDirectory } from "@/features/facilities/components/FacilityDirectory";
import type { FacilityType } from "@/lib/api/domains/facilities/types";
import { localDateInZone } from "@/lib/format/date";
import { can, hasRole } from "@/lib/permissions/access";

export const metadata: Metadata = { title: "Facilities" };

const TYPES = ["hall", "sports_court", "pool", "meeting_room", "bbq_area", "playground", "other"] as const;

/** FAC-01 Facility directory. Filters live in the URL: `?q&date&from&duration&type&minCapacity&equipment`. */
export default function FacilitiesPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<SP> }) {
  return (
    <SectionGate params={params} section="facilities">
      {async (ctx) => {
        const sp = await searchParams;
        const base = `/c/${ctx.camp.slug}`;
        const date = dateParam(sp.date);
        const from = timeParam(sp.from);
        const duration = int(sp.duration, 30, 480);
        const type = oneOf<FacilityType | "">(sp.type, TYPES, "") || undefined;
        const q = str(sp.q, 100);
        const minCapacity = int(sp.minCapacity, 1, 1000);
        const equipment = str(sp.equipment, 60);
        const timeSearch = date && from && duration ? { availableOn: date, from, durationMinutes: duration } : {};
        const res = await getFacilities(ctx.camp.campId, { q, type, minCapacity, equipment, ...timeSearch });
        const resident = hasRole(ctx.access, "resident");
        const manage = can(ctx.access, "facility.manage");
        if (!res.ok)
          return (
            <ProblemView
              ctx={ctx}
              problem={res.problem}
              title="Facilities"
              feature="facilities"
              featureName="Facilities"
              denied="Facilities are for residents and camp managers. Ask your camp admin if you need access."
              errorTitle="We couldn't load facilities. Check your connection and try again."
            />
          );
        return (
          <>
            <PageHeader
              title="Facilities"
              description="Book shared spaces around camp."
              actions={
                <>
                  {resident ? <ButtonLink href={`${base}/facilities/bookings`} variant="outline">My bookings</ButtonLink> : null}
                  {manage ? <ButtonLink href={`${base}/facilities/manage`}>Manage facilities</ButtonLink> : null}
                </>
              }
            />
            <FacilityDirectory
              base={base}
              items={res.data.items}
              canManage={res.data.canManage}
              today={localDateInZone(new Date(), ctx.camp.timeZone)}
              query={{ q, date, from, duration, filtered: Boolean(q || type || minCapacity || equipment || date) }}
            />
          </>
        );
      }}
    </SectionGate>
  );
}
