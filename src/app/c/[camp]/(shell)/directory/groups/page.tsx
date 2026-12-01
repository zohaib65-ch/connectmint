import type { Metadata } from "next";
import { SearchXIcon, UsersRoundIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { PageState } from "@/components/shared/states/PageState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { ItemGroup } from "@/components/ui/item";
import { getGroups } from "@/features/directory/api";
import { CreateGroupLink } from "@/features/directory/components/CreateGroupLink";
import { DirectoryFilters } from "@/features/directory/components/DirectoryFilters";
import { DirectorySearch } from "@/features/directory/components/DirectorySearch";
import { DirectoryTabs } from "@/features/directory/components/DirectoryTabs";
import { KindToggle } from "@/features/directory/components/KindToggle";
import { OfflineNote } from "@/features/directory/components/OfflineNote";
import { Pager } from "@/features/directory/components/Pager";
import { GroupRow } from "@/features/directory/components/GroupRow";
import { RetryError } from "@/features/directory/components/RetryError";
import { cleanPage } from "@/features/directory/schemas";
import { DIRECTORY_PAGE_SIZE } from "@/lib/api/domains/directory/types";
import { hasRole } from "@/lib/permissions/access";

export const metadata: Metadata = { title: "Groups and committees" };

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** DIR-03: groups and committees the viewer may discover, linking to GRP-03 and COM-03. */
export default function DirectoryGroupsPage({
  params,
  searchParams,
}: {
  params: Promise<{ camp: string }>;
  searchParams: Promise<Search>;
}) {
  return (
    <SectionGate params={params} section="directory">
      {async ({ camp, access }) => {
        const base = `/c/${camp.slug}`;
        const isResident = hasRole(access, "resident");
        const header = <PageHeader title="Directory" description="Neighbours who share their profile with the camp." />;
        if (!isResident)
          return (
            <div className="mx-auto max-w-[960px]">
              {header}
              <DirectoryTabs base={base} active="groups" showGroups={false} />
              <PermissionDenied
                reason="Groups and committees are listed for residents."
                backHref={`${base}/directory`}
                backLabel="Go to the directory"
              />
            </div>
          );
        const sp = await searchParams;
        const q = one(sp.q).trim().slice(0, 100);
        const rawKind = one(sp.kind);
        const kind = rawKind === "group" || rawKind === "committee" ? rawKind : undefined;
        const category = one(sp.category).slice(0, 60) || undefined;
        const page = cleanPage(one(sp.page));
        const result = await getGroups(camp.campId, { q: q || undefined, kind, category, page, limit: DIRECTORY_PAGE_SIZE });
        const canCreate = access.flags.isVerifiedAdult;
        return (
          <div className="mx-auto max-w-[960px]">
            <PageHeader
              title="Directory"
              description="Neighbours who share their profile with the camp."
              actions={canCreate ? <CreateGroupLink href={`${base}/groups/new`} className="hidden lg:inline-flex" /> : undefined}
            />
            <DirectoryTabs base={base} active="groups" showGroups />
            {!result.ok && result.problem.status >= 500 ? (
              <RetryError title="We couldn't load groups and committees. Try again." requestId={result.problem.requestId} />
            ) : (
              <PageState result={result}>
                {(data) => (
                  <>
                    <DirectorySearch placeholder="Search groups and committees" label="Search groups and committees">
                      <DirectoryFilters show={{ categories: data.facets.categories.map((c) => ({ value: c.key, label: c.label })) }} />
                    </DirectorySearch>
                    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <KindToggle value={kind ?? "all"} />
                      {canCreate ? <CreateGroupLink href={`${base}/groups/new`} className="lg:hidden" /> : null}
                    </div>
                    <OfflineNote>Showing saved results while you&apos;re offline.</OfflineNote>
                    {data.items.length === 0 ? (
                      q || kind || category ? (
                        <EmptyState
                          icon={SearchXIcon}
                          title={q ? `Nothing matches '${q}'` : "Nothing matches these filters"}
                          description="Try another word or switch between groups and committees."
                        />
                      ) : (
                        <EmptyState
                          icon={UsersRoundIcon}
                          title="No groups or committees yet"
                          description="Groups that residents create and camp committees show here. Start one for your street, sport or hobby."
                          action={canCreate ? <CreateGroupLink href={`${base}/groups/new`} /> : undefined}
                        />
                      )
                    ) : (
                      <>
                        <ItemGroup className="gap-0 overflow-hidden rounded-card border bg-card">
                          {data.items.map((g) => (
                            <GroupRow key={`${g.type}:${g.id}`} group={g} base={base} />
                          ))}
                        </ItemGroup>
                        <Pager page={data.page} pageSize={DIRECTORY_PAGE_SIZE} total={data.total} />
                      </>
                    )}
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
