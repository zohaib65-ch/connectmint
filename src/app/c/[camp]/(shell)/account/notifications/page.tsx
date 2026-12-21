import type { Metadata } from "next";
import { SectionGate } from "@/components/layout/SectionGate";
import { AccountHeader } from "@/features/account/components/AccountHeader";
import { AccountState } from "@/features/account/components/AccountState";
import { getNotifySettings } from "@/features/notify/api";
import { NotifySettings } from "@/features/notify/components/NotifyScreens";

export const metadata: Metadata = { title: "Notifications" };

/** ACC-04 — the shared notification preferences: channels per category, quiet hours, scheduled delivery and devices. */
export default function NotificationPreferencesPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="account">
      {async ({ camp }) => {
        const base = `/c/${camp.slug}`;
        const side = { suite: "campconnect" as const, tenantId: camp.campId };
        const result = await getNotifySettings(side);
        return (
          <>
            <AccountHeader base={base} title="Notifications" />
            <AccountState result={result} base={base} errorTitle="We couldn't load your notification settings. Try again.">
              {(d) => (
                <div className="max-w-[720px]">
                  <NotifySettings key={d.prefs.version} side={side} prefs={d.prefs} devices={d.devices} installHref="/help/notifications" />
                </div>
              )}
            </AccountState>
          </>
        );
      }}
    </SectionGate>
  );
}
