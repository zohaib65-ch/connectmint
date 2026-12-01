import type { Metadata } from "next";
import { PlusIcon } from "lucide-react";
import { SectionGate } from "@/components/layout/SectionGate";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { api, load } from "@/features/account/api";
import { AccountHeader } from "@/features/account/components/AccountHeader";
import { AccountState } from "@/features/account/components/AccountState";
import { CommunityRow } from "@/features/account/components/CommunityRow";

export const metadata: Metadata = { title: "My communities" };

/** ACC-07 My communities: only camps the user belongs to are ever listed. */
export default function CommunitiesPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="account">
      {async ({ camp }) => {
        const base = `/c/${camp.slug}`;
        const result = await load((s) => api.memberships(s));
        return (
          <>
            <AccountHeader
              base={base}
              title="My communities"
              actions={
                <ButtonLink href="/join" variant="outline" prefetch={false}>
                  <PlusIcon aria-hidden />
                  Join another community
                </ButtonLink>
              }
            />
            <AccountState result={result} base={base} errorTitle="We couldn't load your communities. Try again.">
              {(memberships) => (
                <ul className="max-w-[640px] space-y-2">
                  {memberships.map((m) => (
                    <CommunityRow key={m.campId} membership={m} current={m.campId === camp.campId} />
                  ))}
                </ul>
              )}
            </AccountState>
          </>
        );
      }}
    </SectionGate>
  );
}
