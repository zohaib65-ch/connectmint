import type { Metadata } from "next";
import { SectionGate } from "@/components/layout/SectionGate";
import { Separator } from "@/components/ui/separator";
import { api, load } from "@/features/account/api";
import { AccountHeader } from "@/features/account/components/AccountHeader";
import { AccountState } from "@/features/account/components/AccountState";
import { PasswordForm } from "@/features/account/components/PasswordForm";
import { SessionList } from "@/features/account/components/SessionList";
import { MfaCard } from "@/features/security/components/SecurityScreens";

export const metadata: Metadata = { title: "Password and sessions" };

/** ACC-06 Password and sessions, plus two-step verification (M4 Batch 6). */
export default function SecurityPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="account">
      {async ({ camp }) => {
        const base = `/c/${camp.slug}`;
        const result = await load(async (s) => {
          const [sessions, mfa] = await Promise.all([api.authSessions(s), api.mfaStatus(s)]);
          return { sessions, mfa };
        });
        return (
          <>
            <AccountHeader base={base} title="Password and sessions" />
            <AccountState result={result} base={base} errorTitle="We couldn't load your sessions. Try again.">
              {({ sessions, mfa }) => (
                <div className="max-w-[640px] space-y-8">
                  <MfaCard status={mfa} />
                  <Separator />
                  <PasswordForm />
                  <Separator />
                  <SessionList sessions={sessions} timeZone={camp.timeZone} />
                </div>
              )}
            </AccountState>
          </>
        );
      }}
    </SectionGate>
  );
}
