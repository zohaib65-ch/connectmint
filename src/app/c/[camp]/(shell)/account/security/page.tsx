import type { Metadata } from "next";
import { SectionGate } from "@/components/layout/SectionGate";
import { Separator } from "@/components/ui/separator";
import { api, load } from "@/features/account/api";
import { AccountHeader } from "@/features/account/components/AccountHeader";
import { AccountState } from "@/features/account/components/AccountState";
import { PasswordForm } from "@/features/account/components/PasswordForm";
import { SessionList } from "@/features/account/components/SessionList";

export const metadata: Metadata = { title: "Password and sessions" };

/** ACC-06 Password and sessions. */
export default function SecurityPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="account">
      {async ({ camp }) => {
        const base = `/c/${camp.slug}`;
        const result = await load((s) => api.authSessions(s));
        return (
          <>
            <AccountHeader base={base} title="Password and sessions" />
            <AccountState result={result} base={base} errorTitle="We couldn't load your sessions. Try again.">
              {(sessions) => (
                <div className="max-w-[640px] space-y-8">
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
