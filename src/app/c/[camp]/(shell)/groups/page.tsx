import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { getGroupsHome } from "@/features/groups/api";
import { GroupsHome } from "@/features/groups/components/GroupsHome";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("groups").title };

/** GRP-01 Groups home. `?tab=discover&q=&category=`. */
export default function GroupsPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  return (
    <SectionGate params={params} section="groups">
      {async (ctx) => {
        const sp = await searchParams;
        const tab = sp.tab === "discover" ? "discover" : "mine";
        const q = (sp.q ?? "").slice(0, 100);
        const category = sp.category ?? "";
        const res = await getGroupsHome(ctx.camp.campId, { tab, q: q || undefined, category: category || undefined });
        if (!res.ok) {
          const header = <PageHeader title="Groups" description={sectionById("groups").description} />;
          if (res.problem.status === 403)
            return (
              <>
                {header}
                <PermissionDenied reason={res.problem.detail ?? "Groups are for verified adult residents."} />
              </>
            );
          return (
            <>
              {header}
              <ErrorState title="We couldn't load groups" description="Check your connection and try again." requestId={res.problem.requestId} />
            </>
          );
        }
        return (
          <GroupsHome
            key={`${tab}-${category}`}
            campId={ctx.camp.campId}
            base={`/c/${ctx.camp.slug}`}
            timeZone={ctx.camp.timeZone}
            tab={tab}
            q={q}
            category={category}
            list={res.data.list}
            categories={res.data.categories}
          />
        );
      }}
    </SectionGate>
  );
}
