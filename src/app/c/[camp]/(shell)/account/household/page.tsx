import type { Metadata } from "next";
import { PersonPlaceholder } from "@/components/shared/media/InitialsAvatar";
import { HouseIcon } from "lucide-react";
import { SectionGate } from "@/components/layout/SectionGate";
import { HouseChip } from "@/components/shared/display/HouseChip";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api, load } from "@/features/account/api";
import { AccountHeader } from "@/features/account/components/AccountHeader";
import { AccountState } from "@/features/account/components/AccountState";
import { displayableAvatar } from "@/features/account/components/avatar-url";
import { CorrectionList } from "@/features/account/components/CorrectionList";
import { AccountCorrectionRequest } from "@/features/account/components/ProfileForms";
import { HouseholdChildren } from "@/features/account/components/HouseholdChildren";
import { hasRole } from "@/lib/permissions/access";

export const metadata: Metadata = { title: "My household" };

/** ACC-05 My household and correction requests (residents). Children only for guardians, fetched per request. */
export default function HouseholdPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="account">
      {async ({ camp, access }) => {
        const base = `/c/${camp.slug}`;
        const result = await load(async (s) => {
          const [household, corrections] = await Promise.all([api.myHousehold(s, camp.campId), api.householdCorrections(s, camp.campId)]);
          const children =
            household.hasChildren && hasRole(access, "guardian") ? (await api.childrenVisibility(s, camp.campId)).children : [];
          return { household, corrections, children };
        });
        const noHousehold = !result.ok && result.problem.status === 404;
        return (
          <>
            <AccountHeader
              base={base}
              title="My household"
              actions={result.ok ? <AccountCorrectionRequest campId={camp.campId} members={result.data.household.members} /> : undefined}
            />
            {noHousehold ? (
              <EmptyState
                icon={HouseIcon}
                title="No household yet"
                description="Your household isn't set up yet. Ask your camp admin to add you to your house."
              />
            ) : (
              <AccountState result={result} base={base} errorTitle="We couldn't load your household. Try again.">
                {({ household, corrections, children }) => (
                  <div className="max-w-[720px] space-y-8">
                    <Card>
                      <CardHeader>
                        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                          <HouseChip number={household.houseNumber} />
                          <StatusBadge status={household.membershipStatus} />
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-6">
                        <section aria-labelledby="adults-title" className="space-y-2">
                          <h3 id="adults-title" className="text-base font-medium">
                            Adults
                          </h3>
                          <ul className="space-y-2">
                            {household.members.map((m) => {
                              const src = displayableAvatar(m.avatarUrl);
                              return (
                                <li key={m.personId} className="flex min-h-11 items-center gap-3">
                                  <Avatar className="size-10">
                                    {src ? <AvatarImage src={src} alt="" /> : null}
                                    <AvatarFallback className="bg-secondary text-sm">
                                      <PersonPlaceholder className="text-primary" />
                                    </AvatarFallback>
                                  </Avatar>
                                  <span className="font-medium">{m.name}</span>
                                  {m.isMe ? <Badge variant="secondary">You</Badge> : null}
                                  {m.isGuardian ? <span className="text-[13px] text-muted-foreground">Guardian</span> : null}
                                </li>
                              );
                            })}
                          </ul>
                        </section>
                        {children.length ? <HouseholdChildren items={children} /> : null}
                      </CardContent>
                    </Card>
                    <section aria-labelledby="corrections-title" className="space-y-3">
                      <h2 id="corrections-title" className="text-lg">
                        Correction requests
                      </h2>
                      <CorrectionList items={corrections} members={household.members} campId={camp.campId} timeZone={camp.timeZone} />
                    </section>
                  </div>
                )}
              </AccountState>
            )}
          </>
        );
      }}
    </SectionGate>
  );
}
