import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { getNotifyAutomations } from "@/features/notify/api";
import { AutomationScreen } from "@/features/notify/components/AutomationScreen";

export const metadata: Metadata = { title: "Automation" };

/** Automation module: reminders and follow-ups that run on their own (Business Pro and up, module switched on). */
export default function BusinessAutomationPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="Automation" module="automation" permission="workspace.manage">
      {async ({ business, base }) => {
        const side = { suite: "businessconnect" as const, tenantId: business.id };
        const r = await getNotifyAutomations(side);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Automation" business={business} />;
        return (
          <div className="space-y-6">
            <PageHeader title="Automation" description="Reminders and follow-ups that run on their own, through your notification settings and templates." />
            <AutomationScreen side={side} data={r.data} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
