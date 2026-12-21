import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ProblemView } from "@/features/common/ProblemView";
import { getEmergencyContacts } from "@/features/guide/api";
import { getListing } from "@/features/marketplace/api";
import { ListingView } from "@/features/marketplace/components/ListingView";
import { localDateInZone } from "@/lib/format/date";
import { hasRole } from "@/lib/permissions/access";

export const metadata: Metadata = { title: "Staff listing" };

const UNAVAILABLE = "This listing isn't available. It may have been withdrawn, or its verification has expired.";

/** MKT-02 Listing profile and contact. */
export default function ListingPage({ params }: { params: Promise<{ camp: string; listingId: string }> }) {
  return (
    <SectionGate params={params} section="marketplace">
      {async (ctx) => {
        const { listingId } = await params;
        const base = `/c/${ctx.camp.slug}`;
        const crumbs = [{ label: "Marketplace", href: `${base}/marketplace` }, { label: "Individual staff", href: `${base}/marketplace/staff` }];
        const [res, emergencyContacts] = await Promise.all([getListing(ctx.camp.campId, listingId), getEmergencyContacts(ctx.camp.campId)]);
        if (!res.ok)
          return (
            <ProblemView
              ctx={ctx}
              problem={res.problem}
              title="Staff listing"
              breadcrumbs={crumbs}
              feature="marketplace"
              featureName="Staff marketplace"
              denied="The staff marketplace is for resident households."
              notFound={UNAVAILABLE}
              errorTitle="We couldn't load this listing. Try again."
              backHref={`${base}/marketplace`}
              backLabel="Back to marketplace"
            />
          );
        return (
          <>
            <PageHeader title={res.data.staff.displayName} breadcrumbs={crumbs} />
            <ListingView
              ctx={{ campId: ctx.camp.campId, base, timeZone: ctx.camp.timeZone, today: localDateInZone(new Date(), ctx.camp.timeZone), viewerId: ctx.me.id, canContact: hasRole(ctx.access, "resident") }}
              listing={res.data}
              emergencyContacts={emergencyContacts}
            />
          </>
        );
      }}
    </SectionGate>
  );
}
