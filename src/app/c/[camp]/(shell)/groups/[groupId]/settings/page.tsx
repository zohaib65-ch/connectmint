import type { Metadata } from "next";
import { SectionGate } from "@/components/layout/SectionGate";
import { getGroupSettings } from "@/features/groups/api";
import { GroupHeader } from "@/features/groups/components/GroupHeader";
import { GroupLoadError } from "@/features/groups/components/GroupLoadError";
import { GroupSettings } from "@/features/groups/components/GroupSettings";

export const metadata: Metadata = { title: "Group settings" };

/** GRP-06 Group info and settings. `?section=members|requests|invites|posting|safety|ai|danger`. */
export default function GroupSettingsPage({ params, searchParams }: { params: Promise<{ camp: string; groupId: string }>; searchParams: Promise<{ section?: string }> }) {
  return (
    <SectionGate params={params} section="groups">
      {async (ctx) => {
        const base = `/c/${ctx.camp.slug}`;
        const [{ groupId }, { section }] = await Promise.all([params, searchParams]);
        const res = await getGroupSettings(ctx.camp.campId, groupId);
        if (!res.ok) return <GroupLoadError problem={res.problem} base={base} groupId={groupId} what="group settings" />;
        const d = res.data;
        return (
          <>
            <GroupHeader campId={ctx.camp.campId} base={base} group={d.group} active="settings" />
            <GroupSettings
              key={`${section ?? "general"}-${d.group.version}`}
              campId={ctx.camp.campId}
              base={base}
              timeZone={ctx.camp.timeZone}
              meId={ctx.me.id}
              section={section ?? "general"}
              features={ctx.camp.features}
              group={d.group}
              categories={d.categories}
              members={d.members}
              requests={d.requests}
              invite={d.invite}
              reports={d.reports}
            />
          </>
        );
      }}
    </SectionGate>
  );
}
