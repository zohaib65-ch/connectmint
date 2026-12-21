import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { HouseholdGate, HouseholdProblem } from "@/features/households/components/HouseholdGate";
import { getNotifyAdmin } from "@/features/notify/api";
import { NotifyAdmin, NotifyTabs } from "@/features/notify/components/NotifyScreens";

export const metadata: Metadata = { title: "Notification templates" };

/** Templates and delivery log for household managers (M4 Batch 6). */
export default function HouseholdNotifyAdminPage({ params }: { params: Promise<{ household: string }> }) {
  return (
    <HouseholdGate params={params} title="Notification templates" permission="staff.manage">
      {async ({ household, base }) => {
        const side = { suite: "homeconnect" as const, tenantId: household.id };
        const r = await getNotifyAdmin(side);
        if (!r.ok) return <HouseholdProblem base={base} problem={r.problem} title="Notification templates" household={household} />;
        return (
          <div className="space-y-6">
            <PageHeader title="Notifications" description="What this household sends, what a locked phone shows, and what was delivered." />
            <NotifyTabs base={`${base}/notifications`} active="admin" admin />
            <NotifyAdmin side={side} data={r.data} />
          </div>
        );
      }}
    </HouseholdGate>
  );
}
