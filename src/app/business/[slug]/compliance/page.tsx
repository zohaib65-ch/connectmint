import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getCompliance, getMembers } from "@/features/businesses/api";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { ComplianceScreen, type ComplianceTab } from "@/features/businesses/components/ComplianceScreens";
import { can } from "@/features/businesses/labels";

export const metadata: Metadata = { title: "Compliance" };

const TABS: ComplianceTab[] = ["overview", "documents", "certifications"];

/** Documents (contracts, policies, licences) with versions and access, staff certifications and what expires when. */
export default function BusinessCompliancePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ tab?: string }> }) {
  return (
    <BusinessGate params={params} title="Compliance" permission="documents.view">
      {async ({ business, base }) => {
        const [sp, r, members] = await Promise.all([searchParams, getCompliance(business.id), can(business, "team.view") ? getMembers(business.id, null) : null]);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Compliance" business={business} />;
        const tab = TABS.includes(sp.tab as ComplianceTab) ? (sp.tab as ComplianceTab) : "overview";
        return (
          <div className="space-y-6">
            <PageHeader title="Documents and compliance" description={can(business, "documents.manage") ? "Licences, contracts and policies, staff certifications, and what expires when." : "Policies you can read and your own certifications."} />
            <ComplianceScreen business={business} data={r.data} tab={tab} members={members && members.ok ? members.data : []} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
