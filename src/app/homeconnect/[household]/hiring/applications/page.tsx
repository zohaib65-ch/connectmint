import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { getHiringApplications } from "@/features/households/api";
import { ApplicationsTable } from "@/features/households/components/Hiring";
import { HouseholdGate, HouseholdProblem } from "@/features/households/components/HouseholdGate";
import { hiringTabs } from "@/features/households/ops-tabs";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Hiring" };

/** M3 Batch 4: this household's hiring records (private), each at its own step. */
export default function HiringApplicationsPage({ params }: { params: Promise<{ household: string }> }) {
  return (
    <HouseholdGate params={params} title="Hiring" permission="staff.manage" feature="hc.roles">
      {async ({ household, base }) => {
        const r = await getHiringApplications(household.id);
        if (!r.ok) return <HouseholdProblem base={base} problem={r.problem} title="Hiring" household={household} />;
        return (
          <>
            <PageHeader title="Find staff" description="Search workers listed by authorized agencies and verified independents, then hire step by step." />
            <div className="grid gap-4">
              <NavTabs label="Hiring" tabs={hiringTabs(base, r.data.filter((a) => a.status === "open").length)} active="applications" />
              <ApplicationsTable ctx={{ householdId: household.id, base, currency: household.currency, today: localDateInZone(new Date(), household.timeZone) }} rows={r.data} />
            </div>
          </>
        );
      }}
    </HouseholdGate>
  );
}
