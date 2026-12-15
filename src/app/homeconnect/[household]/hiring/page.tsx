import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { getHiringApplications, getHiringDirectory } from "@/features/households/api";
import { HiringDirectory } from "@/features/households/components/Hiring";
import { HouseholdGate, HouseholdProblem } from "@/features/households/components/HouseholdGate";
import { hiringTabs } from "@/features/households/ops-tabs";
import type { JobRole } from "@/lib/api/domains/home-connect/types";
import type { Availability } from "@/lib/api/domains/staff-hiring/types";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Find staff" };

type Search = { q?: string; role?: string; availability?: string; provider?: string };

/** M3 Batch 4 Staff Directory: filter, view and contact workers listed by authorized providers. */
export default function HouseholdHiringPage({ params, searchParams }: { params: Promise<{ household: string }>; searchParams: Promise<Search> }) {
  return (
    <HouseholdGate params={params} title="Find staff" permission="staff.manage" feature="hc.roles">
      {async ({ household, base }) => {
        const sp = await searchParams;
        const filters = { q: (sp.q ?? "").slice(0, 80), role: sp.role ?? "", availability: sp.availability ?? "", provider: sp.provider ?? "" };
        const [r, apps] = await Promise.all([
          getHiringDirectory(household.id, { q: filters.q || undefined, role: (filters.role || undefined) as JobRole | undefined, availability: (filters.availability || undefined) as Availability | undefined, providerId: filters.provider || undefined }),
          getHiringApplications(household.id),
        ]);
        if (!r.ok) return <HouseholdProblem base={base} problem={r.problem} title="Find staff" household={household} />;
        const open = apps.ok ? apps.data.filter((a) => a.status === "open").length : 0;
        return (
          <>
            <PageHeader title="Find staff" description="Search workers listed by authorized agencies and verified independents, then hire step by step." />
            <div className="grid gap-4">
              <NavTabs label="Hiring" tabs={hiringTabs(base, open)} active="directory" />
              <HiringDirectory ctx={{ householdId: household.id, base, currency: household.currency, today: localDateInZone(new Date(), household.timeZone) }} data={r.data} filters={filters} />
            </div>
          </>
        );
      }}
    </HouseholdGate>
  );
}
