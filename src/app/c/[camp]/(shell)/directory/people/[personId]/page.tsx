import type { Metadata } from "next";
import Link from "next/link";
import { PencilIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { DateText } from "@/components/shared/display/DateText";
import { HouseChip } from "@/components/shared/display/HouseChip";
import { MetaList, type MetaItem } from "@/components/shared/display/MetaList";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { PageState } from "@/components/shared/states/PageState";
import { Badge } from "@/components/ui/badge";
import { Item, ItemContent, ItemGroup, ItemTitle } from "@/components/ui/item";
import { getInviteTargets, getPerson } from "@/features/directory/api";
import { ContactActions } from "@/features/directory/components/ContactActions";
import { PersonAvatar } from "@/features/directory/components/PersonAvatar";
import { RetryError } from "@/features/directory/components/RetryError";
import { getEmergencyContacts } from "@/features/guide/api";
import { ReportPersonAction } from "@/features/wall";

export const metadata: Metadata = { title: "Profile" };

/** DIR-04: what a neighbour shares, and Message, Invite or Request introduction within their preferences. */
export default function PersonPage({ params }: { params: Promise<{ camp: string; personId: string }> }) {
  return (
    <SectionGate params={params} section="directory">
      {async ({ camp }) => {
        const base = `/c/${camp.slug}`;
        const { personId } = await params;
        const [result, targets, emergencyContacts] = await Promise.all([
          getPerson(camp.campId, personId),
          getInviteTargets(camp.campId, personId),
          getEmergencyContacts(camp.campId),
        ]);
        const back = { label: "Directory", href: `${base}/directory` };
        if (!result.ok && result.problem.status === 404)
          return (
            <>
              <PageHeader title="Profile" breadcrumbs={[back, { label: "Profile" }]} />
              <PermissionDenied
                reason="This profile isn't available. The person may have hidden their profile."
                backHref={`${base}/directory`}
                backLabel="Go to the directory"
              />
            </>
          );
        if (!result.ok && result.problem.status >= 500)
          return (
            <>
              <PageHeader title="Profile" breadcrumbs={[back, { label: "Profile" }]} />
              <RetryError title="We couldn't load this profile. Try again." requestId={result.problem.requestId} />
            </>
          );
        return (
          <PageState result={result}>
            {({ person, interests, memberships, viewer }) => {
              const meta: MetaItem[] = [
                ...(person.phone
                  ? [
                      {
                        label: "Phone",
                        value: (
                          <a className="underline-offset-4 hover:underline tabular" href={`tel:${person.phone.replace(/\s+/g, "")}`}>
                            {person.phone}
                          </a>
                        ),
                      },
                    ]
                  : []),
                ...(person.email
                  ? [
                      {
                        label: "Email",
                        value: (
                          <a className="break-all underline-offset-4 hover:underline" href={`mailto:${person.email}`}>
                            {person.email}
                          </a>
                        ),
                      },
                    ]
                  : []),
                ...(person.memberSince
                  ? [
                      {
                        label: "Member since",
                        value: <DateText value={`${person.memberSince}T12:00:00Z`} format="date" timeZone={camp.timeZone} />,
                      },
                    ]
                  : []),
              ];
              const sharesMore = Boolean(person.bio || person.phone || person.email || interests?.length || memberships.length);
              return (
                <div className="w-full">
                  <PageHeader
                    title={person.name}
                    breadcrumbs={[back, { label: person.name }]}
                    actions={
                      viewer.isSelf ? null : (
                        <ReportPersonAction
                          campId={camp.campId}
                          personId={person.id}
                          personName={person.name}
                          blocked={viewer.youBlocked}
                          emergencyContacts={emergencyContacts}
                        />
                      )
                    }
                  />
                  <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
                    <SectionCard title="Contact" className="h-fit">
                      <div className="flex flex-col gap-4">
                        <div className="flex items-center gap-3">
                          <PersonAvatar name={person.name} src={person.avatarUrl} size={64} />
                          {person.houseNumber && person.householdId ? (
                            <HouseChip
                              number={person.houseNumber}
                              href={`${base}/directory/households/${person.householdId}`}
                              className="h-8"
                            />
                          ) : null}
                        </div>
                        {viewer.isSelf ? (
                          <ButtonLink href={`${base}/account`} variant="outline" className="h-11 w-full">
                            <PencilIcon aria-hidden />
                            Edit my profile
                          </ButtonLink>
                        ) : (
                          <ContactActions
                            campId={camp.campId}
                            base={base}
                            timeZone={camp.timeZone}
                            person={{ id: person.id, name: person.name }}
                            viewer={viewer}
                            targets={targets}
                          />
                        )}
                      </div>
                    </SectionCard>
                    <div className="flex min-w-0 flex-col gap-6">
                      <SectionCard title="About">
                        {person.bio ? <p className="mb-3 max-w-[72ch]">{person.bio}</p> : null}
                        {!sharesMore ? <p className="mb-3 text-muted-foreground">{person.name} hasn&apos;t shared more details.</p> : null}
                        {meta.length ? <MetaList items={meta} /> : null}
                      </SectionCard>
                      {interests?.length ? (
                        <SectionCard title="Interests">
                          <ul className="flex flex-wrap gap-2">
                            {interests.map((i) => (
                              <li key={i.key}>
                                <Badge variant="secondary" className="h-7 rounded-control px-2.5 text-[13px]">
                                  {i.label}
                                </Badge>
                              </li>
                            ))}
                          </ul>
                        </SectionCard>
                      ) : null}
                      {memberships.length ? (
                        <SectionCard title="Committees and groups">
                          <ItemGroup className="gap-0">
                            {memberships.map((m) => (
                              <Item
                                key={`${m.type}:${m.id}`}
                                size="sm"
                                className="relative rounded-none border-0 border-b px-0 last:border-b-0"
                              >
                                <ItemContent>
                                  <ItemTitle>
                                    <Link
                                      href={m.type === "group" ? `${base}/groups/${m.id}` : `${base}/committees/${m.id}`}
                                      className="underline-offset-4 hover:underline after:absolute after:inset-0"
                                    >
                                      {m.name}
                                    </Link>
                                  </ItemTitle>
                                  <p className="text-[13px] text-muted-foreground">
                                    {m.type === "group" ? "Group" : "Committee"}
                                    {m.role ? `, ${m.role}` : ""}
                                  </p>
                                </ItemContent>
                              </Item>
                            ))}
                          </ItemGroup>
                        </SectionCard>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            }}
          </PageState>
        );
      }}
    </SectionGate>
  );
}
