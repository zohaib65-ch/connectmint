import type { Metadata } from "next";
import { SearchXIcon, UsersRoundIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { PageState } from "@/components/shared/states/PageState";
import { ItemGroup } from "@/components/ui/item";
import { getPeople } from "@/features/directory/api";
import { DirectoryFilters } from "@/features/directory/components/DirectoryFilters";
import { DirectorySearch } from "@/features/directory/components/DirectorySearch";
import { DirectoryTabs } from "@/features/directory/components/DirectoryTabs";
import { FilterChips, hrefWithout, type Chip } from "@/features/directory/components/FilterChips";
import { OfflineNote } from "@/features/directory/components/OfflineNote";
import { Pager } from "@/features/directory/components/Pager";
import { PersonRow } from "@/features/directory/components/PersonRow";
import { RetryError } from "@/features/directory/components/RetryError";
import { cleanHouse, cleanPage } from "@/features/directory/schemas";
import { DIRECTORY_PAGE_SIZE } from "@/lib/api/domains/directory/types";
import { hasRole } from "@/lib/permissions/access";

export const metadata: Metadata = { title: "Directory" };

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** DIR-01: people who share their profile with the camp. */
export default function DirectoryPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Search> }) {
  return (
    <SectionGate params={params} section="directory">
      {async ({ camp, access }) => {
        const base = `/c/${camp.slug}`;
        const path = `${base}/directory`;
        const sp = await searchParams;
        const q = one(sp.q).trim().slice(0, 100);
        const house = cleanHouse(one(sp.house));
        const interest = one(sp.interest).split(",").filter(Boolean).slice(0, 5);
        const membership = one(sp.membership) || undefined;
        const page = cleanPage(one(sp.page));
        const result = await getPeople(camp.campId, { q: q || undefined, house, interest, membership, page, limit: DIRECTORY_PAGE_SIZE });
        const current = { q: q || undefined, house, interest: interest.join(",") || undefined, membership };
        const isResident = hasRole(access, "resident");
        return (
          <div className="mx-auto max-w-[960px]">
            <PageHeader title="Directory" description="Neighbours who share their profile with the camp." />
            <DirectoryTabs base={base} active="people" showGroups={isResident} />
            {!result.ok && result.problem.status >= 500 ? (
              <RetryError
                title="We couldn't load the directory. Check your connection and try again."
                requestId={result.problem.requestId}
              />
            ) : (
              <PageState result={result}>
                {(data) => {
                  const interestLabel = (k: string) => data.facets.interests.find((i) => i.key === k)?.label ?? k;
                  const membershipLabel = data.facets.memberships.find((m) => `${m.type}:${m.id}` === membership)?.name;
                  const chips: Chip[] = [
                    ...(house ? [{ key: "house", label: `House ${house}`, href: hrefWithout(path, current, ["house"]) }] : []),
                    ...interest.map((k) => ({
                      key: `interest:${k}`,
                      label: interestLabel(k),
                      href: hrefWithout(path, current, [], { interest: interest.filter((x) => x !== k).join(",") }),
                    })),
                    ...(membership
                      ? [
                          {
                            key: "membership",
                            label: membershipLabel ?? "Committee or group",
                            href: hrefWithout(path, current, ["membership"]),
                          },
                        ]
                      : []),
                  ];
                  const filtered = Boolean(q || chips.length);
                  const clearHref = hrefWithout(path, current, ["house", "interest", "membership", "q"]);
                  return (
                    <>
                      <DirectorySearch placeholder="Search by name or house number" label="Search people">
                        <DirectoryFilters
                          show={{
                            house: true,
                            interests: data.facets.interests.map((i) => ({ value: i.key, label: i.label })),
                            memberships: data.facets.memberships.map((m) => ({
                              value: `${m.type}:${m.id}`,
                              label: `${m.name} (${m.type === "group" ? "Group" : "Committee"})`,
                            })),
                          }}
                        />
                      </DirectorySearch>
                      <OfflineNote>Showing saved results while you&apos;re offline.</OfflineNote>
                      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                        <p aria-live="polite" className="text-sm text-muted-foreground tabular">
                          {data.total} {data.total === 1 ? "person" : "people"}
                        </p>
                        <FilterChips chips={chips} clearHref={clearHref} />
                      </div>
                      {data.items.length === 0 ? (
                        filtered ? (
                          <EmptyState
                            icon={SearchXIcon}
                            title="No one matches your search"
                            description="Try a different name or house number, or clear filters."
                            action={
                              <ButtonLink href={clearHref} variant="outline" className="h-11">
                                Clear filters
                              </ButtonLink>
                            }
                          />
                        ) : (
                          <EmptyState
                            icon={UsersRoundIcon}
                            title="No profiles yet"
                            description="Neighbours appear here once they choose to share their profile. You can share yours in privacy settings."
                            action={
                              isResident ? (
                                <ButtonLink href={`${base}/account/privacy`} className="h-11">
                                  Open privacy settings
                                </ButtonLink>
                              ) : undefined
                            }
                          />
                        )
                      ) : (
                        <>
                          <ItemGroup className="gap-0 overflow-hidden rounded-card border bg-card">
                            {data.items.map((p) => (
                              <PersonRow key={p.id} person={p} base={base} />
                            ))}
                          </ItemGroup>
                          <Pager page={data.page} pageSize={DIRECTORY_PAGE_SIZE} total={data.total} />
                        </>
                      )}
                    </>
                  );
                }}
              </PageState>
            )}
          </div>
        );
      }}
    </SectionGate>
  );
}
