import type { Metadata } from "next";
import { SectionGate } from "@/components/layout/SectionGate";
import { Separator } from "@/components/ui/separator";
import { api, load } from "@/features/account/api";
import { AccountHeader } from "@/features/account/components/AccountHeader";
import { AccountState } from "@/features/account/components/AccountState";
import { MuteList } from "@/features/account/components/MuteList";
import { NotificationMatrix } from "@/features/account/components/NotificationMatrix";
import { PushDeviceCard } from "@/features/account/components/PushDeviceCard";

export const metadata: Metadata = { title: "Notifications" };

/** ACC-04 Notification preferences: push on this device, channels per category, quiet hours and mutes. */
export default function NotificationPreferencesPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="account">
      {async ({ camp }) => {
        const base = `/c/${camp.slug}`;
        const result = await load(async (s) => {
          const [prefs, mutes] = await Promise.all([api.notificationPreferences(s, camp.campId), api.mutes(s, camp.campId)]);
          return { prefs, mutes };
        });
        return (
          <>
            <AccountHeader base={base} title="Notifications" />
            <AccountState result={result} base={base} errorTitle="We couldn't load your notification settings. Try again.">
              {({ prefs, mutes }) => (
                <div className="max-w-[720px] space-y-8">
                  <PushDeviceCard />
                  <NotificationMatrix campId={camp.campId} prefs={prefs} />
                  <Separator />
                  <MuteList mutes={mutes} campId={camp.campId} timeZone={camp.timeZone} />
                </div>
              )}
            </AccountState>
          </>
        );
      }}
    </SectionGate>
  );
}
