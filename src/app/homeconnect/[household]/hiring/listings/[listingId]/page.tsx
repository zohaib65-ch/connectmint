import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getHiringListing } from "@/features/households/api";
import { ListingProfile } from "@/features/households/components/Hiring";
import { HouseholdGate, HouseholdProblem } from "@/features/households/components/HouseholdGate";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Worker profile" };

/** M3 Batch 4 View profile: the public listing, shown apart from this household's private hiring record. */
export default function HiringListingPage({ params }: { params: Promise<{ household: string; listingId: string }> }) {
  return (
    <HouseholdGate params={params} title="Worker profile" permission="staff.manage" feature="hc.roles">
      {async ({ household, base }) => {
        const { listingId } = await params;
        const crumbs = [{ label: "Find staff", href: `${base}/hiring` }, { label: "Profile" }];
        const r = await getHiringListing(household.id, listingId);
        if (!r.ok) return <HouseholdProblem base={`${base}/hiring`} problem={r.problem} title="Worker profile" breadcrumbs={crumbs} household={household} />;
        return (
          <>
            <PageHeader title={r.data.name} description={r.data.headline} breadcrumbs={[{ label: "Find staff", href: `${base}/hiring` }, { label: r.data.name }]} />
            <ListingProfile ctx={{ householdId: household.id, base, currency: household.currency, today: localDateInZone(new Date(), household.timeZone) }} listing={r.data} />
          </>
        );
      }}
    </HouseholdGate>
  );
}
