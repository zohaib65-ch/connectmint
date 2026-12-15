import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { getHiringApplication, getProperties } from "@/features/households/api";
import { ApplicationDetail } from "@/features/households/components/Hiring";
import { HouseholdGate, HouseholdProblem } from "@/features/households/components/HouseholdGate";
import { applicationBadge } from "@/features/households/labels";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Hiring record" };

/** M3 Batch 4 hiring record: steps, the next action, checks, private notes and history. */
export default function HiringApplicationPage({ params }: { params: Promise<{ household: string; applicationId: string }> }) {
  return (
    <HouseholdGate params={params} title="Hiring record" permission="staff.manage" feature="hc.roles">
      {async ({ household, base }) => {
        const { applicationId } = await params;
        const crumbs = [
          { label: "Find staff", href: `${base}/hiring` },
          { label: "Hiring", href: `${base}/hiring/applications` },
        ];
        const [r, props] = await Promise.all([getHiringApplication(household.id, applicationId), getProperties(household.id)]);
        if (!r.ok) return <HouseholdProblem base={`${base}/hiring/applications`} problem={r.problem} title="Hiring record" breadcrumbs={[...crumbs, { label: "Record" }]} household={household} />;
        return (
          <>
            <PageHeader
              title={r.data.listing.name}
              description={`${r.data.listing.headline} · ${r.data.listing.provider.name}. Private to ${household.name}.`}
              breadcrumbs={[...crumbs, { label: r.data.listing.name }]}
              actions={<StatusBadge {...applicationBadge[r.data.status]} />}
            />
            <ApplicationDetail
              ctx={{ householdId: household.id, base, currency: household.currency, today: localDateInZone(new Date(), household.timeZone) }}
              app={r.data}
              properties={props.ok ? props.data.map((p) => ({ id: p.id, name: p.name })) : []}
            />
          </>
        );
      }}
    </HouseholdGate>
  );
}
