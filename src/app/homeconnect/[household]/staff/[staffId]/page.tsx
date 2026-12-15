import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getProperties, getStaffProfile } from "@/features/households/api";
import { HouseholdGate, HouseholdProblem } from "@/features/households/components/HouseholdGate";
import { StaffProfile } from "@/features/households/components/StaffManagement";
import { can, hasFeature } from "@/features/households/labels";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Staff profile" };

const TABS = ["employment", "schedule", "documents", "messages"] as const;
type Tab = (typeof TABS)[number];

/** M3 staff profile: employment, schedule, documents (plan) and messages (role), with Edit role / Schedule / Status. */
export default function HouseholdStaffProfilePage({ params, searchParams }: { params: Promise<{ household: string; staffId: string }>; searchParams: Promise<{ tab?: string }> }) {
  return (
    <HouseholdGate params={params} title="Staff profile">
      {async ({ household, base }) => {
        const [{ staffId }, sp] = await Promise.all([params, searchParams]);
        const withMessages = can(household, "staff.message");
        const [r, properties] = await Promise.all([getStaffProfile(household.id, staffId, withMessages, can(household, "payroll.view") && hasFeature(household, "hc.payroll")), getProperties(household.id)]);
        const crumbs = [{ label: "Staff", href: `${base}/staff` }, { label: "Profile" }];
        if (!r.ok) return <HouseholdProblem base={`${base}/staff`} problem={r.problem} title="Staff profile" breadcrumbs={crumbs} household={household} />;
        if (!properties.ok) return <HouseholdProblem base={base} problem={properties.problem} title="Staff profile" breadcrumbs={crumbs} household={household} />;
        let tab: Tab = TABS.includes(sp.tab as Tab) ? (sp.tab as Tab) : "employment";
        if ((tab === "documents" && !r.data.staff.documents) || (tab === "messages" && !withMessages)) tab = "employment";
        const today = localDateInZone(new Date(), household.timeZone);
        return (
          <>
            <PageHeader title={r.data.staff.name} breadcrumbs={[{ label: "Staff", href: `${base}/staff` }, { label: r.data.staff.name }]} />
            <StaffProfile household={household} s={r.data.staff} properties={properties.data} messages={r.data.messages} salary={r.data.salary} tab={tab} today={today} />
          </>
        );
      }}
    </HouseholdGate>
  );
}
