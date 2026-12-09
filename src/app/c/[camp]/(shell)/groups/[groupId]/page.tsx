import type { Metadata } from "next";
import { SectionGate } from "@/components/layout/SectionGate";
import { getGroupChat } from "@/features/groups/api";
import { GroupChat } from "@/features/groups/components/GroupChat";
import { GroupHeader } from "@/features/groups/components/GroupHeader";
import { GroupJoinView } from "@/features/groups/components/GroupJoinView";
import { GroupLoadError } from "@/features/groups/components/GroupLoadError";

export const metadata: Metadata = { title: "Group" };

/** GRP-03 Group chat; non-members see the public preview or the private request view. */
export default function GroupPage({ params, searchParams }: { params: Promise<{ camp: string; groupId: string }>; searchParams: Promise<{ around?: string }> }) {
  return (
    <SectionGate params={params} section="groups">
      {async (ctx) => {
        const base = `/c/${ctx.camp.slug}`;
        const [{ groupId }, { around }] = await Promise.all([params, searchParams]);
        const res = await getGroupChat(ctx.camp.campId, groupId, around);
        if (!res.ok) return <GroupLoadError problem={res.problem} base={base} what="this group" />;
        const { group, page, preview, members, stickers } = res.data;
        return (
          <>
            <GroupHeader campId={ctx.camp.campId} base={base} group={group} active="chat" />
            {page ? (
              <GroupChat
                key={group.id}
                campId={ctx.camp.campId}
                base={base}
                timeZone={ctx.camp.timeZone}
                me={{ id: ctx.me.id, name: ctx.me.name }}
                group={group}
                page={page}
                members={members}
                stickers={stickers}
                features={ctx.camp.features}
                around={around}
              />
            ) : (
              <GroupJoinView campId={ctx.camp.campId} me={ctx.me.id} timeZone={ctx.camp.timeZone} group={group} preview={preview} />
            )}
          </>
        );
      }}
    </SectionGate>
  );
}
