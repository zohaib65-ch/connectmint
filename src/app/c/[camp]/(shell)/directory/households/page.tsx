import type { Metadata } from "next";
import { HouseIcon, SearchXIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { PageState } from "@/components/shared/states/PageState";
import { getHouseholds } from "@/features/directory/api";
import { DirectoryFilters } from "@/features/directory/components/DirectoryFilters";
import { DirectorySearch } from "@/features/directory/components/DirectorySearch";
import { DirectoryTabs } from "@/features/directory/components/DirectoryTabs";
import { FilterChips, hrefWithout, type Chip } from "@/features/directory/components/FilterChips";
import { HouseholdList } from "@/features/directory/components/HouseholdList";
import { OfflineNote } from "@/features/directory/components/OfflineNote";
import { RetryError } from "@/features/directory/components/RetryError";
import { cleanHouse, cleanPage } from "@/features/directory/schemas";
import { DIRECTORY_PAGE_SIZE, MEMBERSHIP_STATUSES, type MembershipStatus } from "@/lib/api/domains/directory/types";
import { can, hasRole } from "@/lib/permissions/access";

export const metadata: Metadata = { title: "Households" };

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** DIR-02: households by house number. No child data and no total member count. */
export default function HouseholdsPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Search> }) {
  return (
    <SectionGate params={params} section="directory">
      {async ({ camp, access }) => {
        const base = `/c/${camp.slug}`;
        const path = `${base}/directory/households`;
        const sp = await searchParams;
        const manages = can(access, "members.manage");
        const q = one(sp.q).trim().slice(0, 100);
        const house = cleanHouse(one(sp.house));
        const rawStatus = one(sp.status);
        const status = manages && MEMBERSHIP_STATUSES.some((s) => s.value === rawStatus) ? (rawStatus as MembershipStatus) : undefined;
        const sort = one(sp.sort) === "-house" ? "-house" : "house";
        const page = cleanPage(one(sp.page));
        const result = await getHouseholds(camp.campId, { q: q || undefined, house, status, sort, page, limit: DIRECTORY_PAGE_SIZE });
        const current = { q: q || undefined, house, status, sort: sort === "-house" ? sort : undefined };
        const chips: Chip[] = [
          ...(house ? [{ key: "house", label: `House ${house}`, href: hrefWithout(path, current, ["house"]) }] : []),
          ...(status
            ? [
                {
                  key: "status",
                  label: MEMBERSHIP_STATUSES.find((s) => s.value === status)!.label,
                  href: hrefWithout(path, current, ["status"]),
                },
              ]
            : []),
        ];
        const clearHref = hrefWithout(path, current, ["house", "status", "q"]);
        return (
          <div className="mx-auto max-w-[960px]">
            <PageHeader title="Directory" description="Neighbours who share their profile with the camp." />
            <DirectoryTabs base={base} active="households" showGroups={hasRole(access, "resident")} />
            <DirectorySearch placeholder="Search by house number or name" label="Search households">
              <DirectoryFilters show={{ house: true, statuses: manages ? MEMBERSHIP_STATUSES : undefined }} />
            </DirectorySearch>
            <OfflineNote>Showing saved results while you&apos;re offline.</OfflineNote>
            {!result.ok && result.problem.status >= 500 ? (
              <RetryError title="We couldn't load households. Try again." requestId={result.problem.requestId} />
            ) : (
              <PageState result={result}>
                {(data) => (
                  <>
                    <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                      <p className="text-sm text-muted-foreground tabular">
                        {data.total} {data.total === 1 ? "household" : "households"}
                      </p>
                      <FilterChips chips={chips} clearHref={clearHref} />
                    </div>
                    <HouseholdList
                      rows={data.items}
                      base={base}
                      page={data.page}
                      pageSize={DIRECTORY_PAGE_SIZE}
                      total={data.total}
                      sort={sort}
                      empty={
                        q || chips.length ? (
                          <EmptyState
                            icon={SearchXIcon}
                            title={q ? `No household matches '${q}'` : "No household matches these filters"}
                            description="Check the house number or clear filters."
                            action={
                              <ButtonLink href={clearHref} variant="outline" className="h-11">
                                Clear filters
                              </ButtonLink>
                            }
                          />
                        ) : (
                          <EmptyState
                            icon={HouseIcon}
                            title="No households listed yet"
                            description="Households appear here once your camp admin adds them."
                            action={
                              hasRole(access, "camp_admin") ? (
                                <ButtonLink href={`${base}/admin/residents`} className="h-11">
                                  Add residents
                                </ButtonLink>
                              ) : undefined
                            }
                          />
                        )
                      }
                    />
                  </>
                )}
              </PageState>
            )}
          </div>
        );
      }}
    </SectionGate>
  );
}
