import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { HouseholdGate, HouseholdProblem } from "@/features/households/components/HouseholdGate";
import { can } from "@/features/households/labels";
import { getNotifySettings } from "@/features/notify/api";
import { NotifySettings, NotifyTabs } from "@/features/notify/components/NotifyScreens";

export const metadata: Metadata = { title: "Notification settings" };

/** Channels per category, quiet hours, scheduled delivery and devices (M4 Batch 6). */
export default function HouseholdNotifySettingsPage({ params }: { params: Promise<{ household: string }> }) {
  return (
    <HouseholdGate params={params} title="Notification settings">
      {async ({ household, base }) => {
        const side = { suite: "homeconnect" as const, tenantId: household.id };
        const r = await getNotifySettings(side);
        if (!r.ok) return <HouseholdProblem base={base} problem={r.problem} title="Notification settings" household={household} />;
        return (
          <div className="space-y-6">
            <PageHeader title="Notifications" description="Choose what you hear about from this household, and where." />
            <NotifyTabs base={`${base}/notifications`} active="settings" admin={can(household, "staff.manage")} />
            <NotifySettings key={r.data.prefs.version} side={side} prefs={r.data.prefs} devices={r.data.devices} installHref="/help/notifications" />
          </div>
        );
      }}
    </HouseholdGate>
  );
}
