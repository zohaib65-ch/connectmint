import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { getMaintenance } from "@/features/households/api";
import { HouseholdGate, HouseholdProblem } from "@/features/households/components/HouseholdGate";
import { MaintenanceScreen, type MaintenanceTab } from "@/features/households/components/Maintenance";
import { maintenanceTabs } from "@/features/households/ops-tabs";
import { can } from "@/features/households/labels";

export const metadata: Metadata = { title: "Maintenance" };

type Search = { tab?: string; property?: string };

/** M3 Batch 3 maintenance: recurring schedules per property with reminders, job history with costs, and vendors. */
export default function HouseholdMaintenancePage({ params, searchParams }: { params: Promise<{ household: string }>; searchParams: Promise<Search> }) {
  return (
    <HouseholdGate params={params} title="Maintenance" permission="maintenance.view">
      {async ({ household, base }) => {
        const sp = await searchParams;
        const tab: MaintenanceTab = sp.tab === "history" || sp.tab === "vendors" ? sp.tab : "schedules";
        const r = await getMaintenance(household.id);
        if (!r.ok) return <HouseholdProblem base={base} problem={r.problem} title="Maintenance" household={household} />;
        const today = new Intl.DateTimeFormat("en-CA", { timeZone: household.timeZone }).format(new Date());
        const property = r.data.properties.some((p) => p.id === sp.property) ? sp.property : undefined;
        return (
          <>
            <PageHeader title="Maintenance" description="Regular jobs at each property, reminders before they’re due, what each job cost and who you call." />
            <div className="grid gap-4">
              <NavTabs label="Maintenance" tabs={maintenanceTabs(base)} active={tab} />
              <MaintenanceScreen ctx={{ householdId: household.id, currency: household.currency, today, manage: can(household, "properties.manage") }} overview={r.data} tab={tab} property={property} />
            </div>
          </>
        );
      }}
    </HouseholdGate>
  );
}
