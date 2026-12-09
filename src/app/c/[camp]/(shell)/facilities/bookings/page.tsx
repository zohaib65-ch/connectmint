import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { ProblemView } from "@/features/common/ProblemView";
import { oneOf, type SP } from "@/features/common/params";
import { getMyBookings } from "@/features/facilities/api";
import { MyBookings } from "@/features/facilities/components/MyBookings";
import { can, hasRole } from "@/lib/permissions/access";

export const metadata: Metadata = { title: "My bookings" };

const DENIED = "My bookings is for residents. Camp managers can see all bookings in Facility management.";

/** FAC-03 My bookings. `?tab=upcoming|past|cancelled`. */
/** Server time the list was loaded (shown in the offline banner). */
const loadedAt = () => Date.now();

export default function MyBookingsPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<SP> }) {
  return (
    <SectionGate params={params} section="facilities">
      {async (ctx) => {
        const sp = await searchParams;
        const base = `/c/${ctx.camp.slug}`;
        const header = (
          <PageHeader
            title="My bookings"
            description="Bookings made by anyone in your household."
            breadcrumbs={[{ label: "Facilities", href: `${base}/facilities` }, { label: "My bookings" }]}
            actions={<ButtonLink href={`${base}/facilities`}>Book a facility</ButtonLink>}
          />
        );
        if (!hasRole(ctx.access, "resident"))
          return (
            <>
              <PageHeader title="My bookings" />
              <PermissionDenied
                reason={DENIED}
                backHref={can(ctx.access, "facility.manage") ? `${base}/facilities/manage?tab=bookings` : `${base}/facilities`}
                backLabel={can(ctx.access, "facility.manage") ? "Open facility management" : "Back to facilities"}
              />
            </>
          );
        const tab = oneOf(sp.tab, ["upcoming", "past", "cancelled"] as const, "upcoming");
        const res = await getMyBookings(ctx.camp.campId, tab);
        if (!res.ok)
          return <ProblemView ctx={ctx} problem={res.problem} title="My bookings" feature="facilities" featureName="Facilities" denied={DENIED} errorTitle="We couldn't load your bookings. Try again." />;
        return (
          <>
            {header}
            <MyBookings campId={ctx.camp.campId} base={base} timeZone={ctx.camp.timeZone} viewerId={ctx.me.id} tab={tab} items={res.data.items} loadedAt={loadedAt()} />
          </>
        );
      }}
    </SectionGate>
  );
}
