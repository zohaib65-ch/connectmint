import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { getNotifyAdmin } from "@/features/notify/api";
import { NotifyAdmin, NotifyTabs } from "@/features/notify/components/NotifyScreens";

export const metadata: Metadata = { title: "Notification templates" };

/** Templates and delivery log for owners and admins (M4 Batch 6). */
export default function BusinessNotifyAdminPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="Notification templates" permission="workspace.manage">
      {async ({ business, base }) => {
        const side = { suite: "businessconnect" as const, tenantId: business.id };
        const r = await getNotifyAdmin(side);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Notification templates" business={business} />;
        return (
          <div className="space-y-6">
            <PageHeader title="Notifications" description="What this business sends, what a locked phone shows, and what was delivered." />
            <NotifyTabs base={`${base}/notifications`} active="admin" admin />
            <NotifyAdmin side={side} data={r.data} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
