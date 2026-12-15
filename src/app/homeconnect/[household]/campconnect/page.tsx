import type { Metadata } from "next";
import { Link2Icon } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { getCampCoordination, getCampLink } from "@/features/households/api";
import { CampLinkScreen, CoordinationScreen } from "@/features/households/components/CampConnect";
import { HouseholdGate, HouseholdProblem } from "@/features/households/components/HouseholdGate";
import { can } from "@/features/households/labels";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "CampConnect" };

/**
 * M3 Batch 4 authorized CampConnect integration: connect this household to the resident's camp account, approve exactly
 * which calendar items are shared, see what the camp sees, disconnect; and plan staff schedules around community events.
 */
export default function CampConnectPage({ params, searchParams }: { params: Promise<{ household: string }>; searchParams: Promise<{ tab?: string }> }) {
  return (
    <HouseholdGate params={params} title="CampConnect">
      {async ({ household, base }) => {
        const sp = await searchParams;
        const r = await getCampLink(household.id);
        if (!r.ok) return <HouseholdProblem base={base} problem={r.problem} title="CampConnect" household={household} />;
        const planning = can(household, "staff.manage");
        const tab = sp.tab === "plan" && planning && r.data.connection ? "plan" : "sharing";
        const tabs = [
          { id: "sharing", label: "Sharing", href: `${base}/campconnect` },
          ...(planning ? [{ id: "plan", label: "Plan around events", href: `${base}/campconnect?tab=plan` }] : []),
        ];
        let body = <CampLinkScreen ctx={{ householdId: household.id, householdName: household.name }} link={r.data} />;
        if (sp.tab === "plan" && planning && !r.data.connection) {
          body = <EmptyState icon={Link2Icon} title="Connect your camp first" description="Once this household is connected, community events show here beside your staff schedules." action={<ButtonLink href={`${base}/campconnect`}>Go to Sharing</ButtonLink>} />;
        } else if (tab === "plan") {
          const c = await getCampCoordination(household.id, localDateInZone(new Date(), household.timeZone));
          body = c.ok ? <CoordinationScreen data={c.data} /> : <HouseholdProblem base={base} problem={c.problem} title="CampConnect" household={household} header={false} />;
        }
        return (
          <>
            <PageHeader title="CampConnect" description="Link this household to your camp account. You choose exactly which calendar items the camp sees; conversations and payroll are never shared." />
            <div className="grid gap-4">
              <NavTabs label="CampConnect" tabs={tabs} active={sp.tab === "plan" && planning ? "plan" : "sharing"} />
              {body}
            </div>
          </>
        );
      }}
    </HouseholdGate>
  );
}
