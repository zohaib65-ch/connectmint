import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { can } from "@/features/businesses/labels";
import { getNotifySettings } from "@/features/notify/api";
import { NotifySettings, NotifyTabs } from "@/features/notify/components/NotifyScreens";

export const metadata: Metadata = { title: "Notification settings" };

/** Channels per category, quiet hours, scheduled delivery and devices (M4 Batch 6). */
export default function BusinessNotifySettingsPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="Notification settings">
      {async ({ business, base }) => {
        const side = { suite: "businessconnect" as const, tenantId: business.id };
        const r = await getNotifySettings(side);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Notification settings" business={business} />;
        return (
          <div className="space-y-6">
            <PageHeader title="Notifications" description="Choose what you hear about from this business, and where." />
            <NotifyTabs base={`${base}/notifications`} active="settings" admin={can(business, "workspace.manage")} />
            <NotifySettings key={r.data.prefs.version} side={side} prefs={r.data.prefs} devices={r.data.devices} installHref="/help/notifications" />
          </div>
        );
      }}
    </BusinessGate>
  );
}
