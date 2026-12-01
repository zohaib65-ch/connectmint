import type { Metadata } from "next";
import Link from "next/link";
import { InfoIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { DateText } from "@/components/shared/display/DateText";
import { HouseChip } from "@/components/shared/display/HouseChip";
import { MetaList } from "@/components/shared/display/MetaList";
import { PageState } from "@/components/shared/states/PageState";
import { Alert, AlertAction, AlertDescription } from "@/components/ui/alert";
import { Item, ItemActions, ItemContent, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { getHousehold } from "@/features/directory/api";
import { ChildrenSection } from "@/features/directory/components/ChildrenSection";
import { MembershipBadge } from "@/features/directory/components/HouseholdList";
import { MessageAction } from "@/features/directory/components/MessageAction";
import { PersonAvatar } from "@/features/directory/components/PersonAvatar";
import { RetryError } from "@/features/directory/components/RetryError";
import { hasRole } from "@/lib/permissions/access";

export const metadata: Metadata = { title: "Household" };

/** DIR-05: house, adults, status and, for authorised roles, guardian-approved children (fetched separately). */
export default function HouseholdPage({ params }: { params: Promise<{ camp: string; householdId: string }> }) {
  return (
    <SectionGate params={params} section="directory">
      {async ({ camp, access }) => {
        const base = `/c/${camp.slug}`;
        const { householdId } = await params;
        const result = await getHousehold(camp.campId, householdId);
        const back = { label: "Households", href: `${base}/directory/households` };
        if (!result.ok && result.problem.status >= 500)
          return (
            <>
              <PageHeader title="Household" breadcrumbs={[back, { label: "Household" }]} />
              <RetryError title="We couldn't load this household. Try again." requestId={result.problem.requestId} />
            </>
          );
        return (
          <PageState result={result}>
            {(h) => (
              <div className="mx-auto max-w-[720px]">
                <PageHeader title={`House ${h.houseNumber}`} breadcrumbs={[back, { label: `House ${h.houseNumber}` }]} />
                <div className="flex flex-col gap-6">
                  <HouseChip number={h.houseNumber} className="h-8 w-fit" />
                  <MetaList
                    className="lg:flex lg:flex-wrap lg:gap-x-8"
                    items={[
                      { label: "Membership status", value: <MembershipBadge status={h.membershipStatus} /> },
                      { label: "Adults", value: <span className="tabular">{h.adultCount}</span> },
                      ...(h.memberSince
                        ? [
                            {
                              label: "Member since",
                              value: <DateText value={`${h.memberSince}T12:00:00Z`} format="date" timeZone={camp.timeZone} />,
                            },
                          ]
                        : []),
                    ]}
                  />
                  {h.viewer.isOwnHousehold ? (
                    <Alert>
                      <InfoIcon aria-hidden />
                      <AlertDescription className="text-foreground">
                        This is your household. To change these details, send a correction request.
                      </AlertDescription>
                      <AlertAction>
                        <ButtonLink href={`${base}/account/household`} variant="outline" size="sm" className="h-11">
                          Request correction
                        </ButtonLink>
                      </AlertAction>
                    </Alert>
                  ) : null}
                  <SectionCard title="Adults">
                    {h.adults.length === 0 ? (
                      <div className="space-y-3">
                        <p className="text-muted-foreground">No adults are listed for this household yet.</p>
                        {hasRole(access, "camp_admin") ? (
                          <ButtonLink href={`${base}/admin/residents`} variant="outline" className="h-11">
                            Manage household
                          </ButtonLink>
                        ) : null}
                      </div>
                    ) : (
                      <ItemGroup className="gap-0">
                        {h.adults.map((a, i) => (
                          <Item
                            key={a.personId ?? `resident-${i}`}
                            size="sm"
                            className="relative rounded-none border-0 border-b px-0 last:border-b-0"
                          >
                            <ItemMedia>
                              <PersonAvatar name={a.optedIn ? a.name : undefined} src={a.avatarUrl} />
                            </ItemMedia>
                            <ItemContent>
                              <ItemTitle>
                                {a.optedIn && a.personId ? (
                                  <Link
                                    href={`${base}/directory/people/${a.personId}`}
                                    className="underline-offset-4 hover:underline after:absolute after:inset-0"
                                  >
                                    {a.name}
                                  </Link>
                                ) : (
                                  <span className="text-muted-foreground">Resident</span>
                                )}
                              </ItemTitle>
                            </ItemContent>
                            {a.optedIn && a.personId && a.canMessage && a.name ? (
                              <ItemActions className="relative z-10">
                                <MessageAction href={`${base}/messages/new?to=${encodeURIComponent(a.personId)}`} name={a.name} />
                              </ItemActions>
                            ) : null}
                          </Item>
                        ))}
                      </ItemGroup>
                    )}
                  </SectionCard>
                  {h.viewer.canViewChildren ? (
                    <ChildrenSection campId={camp.campId} householdId={h.id} />
                  ) : h.childCount > 0 ? (
                    <SectionCard title="Children">
                      <p className="text-sm">{h.childCount === 1 ? "1 child" : `${h.childCount} children`}</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Children&apos;s names and ages are shown only to camp admins and the children&apos;s coordinator, with each
                        guardian&apos;s permission.
                      </p>
                    </SectionCard>
                  ) : null}
                </div>
              </div>
            )}
          </PageState>
        );
      }}
    </SectionGate>
  );
}
