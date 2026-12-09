import type { Metadata } from "next";
import { SectionGate } from "@/components/layout/SectionGate";
import { getGroupPlan } from "@/features/groups/api";
import { GroupHeader } from "@/features/groups/components/GroupHeader";
import { GroupLoadError } from "@/features/groups/components/GroupLoadError";
import { GroupPlan } from "@/features/groups/components/GroupPlan";

export const metadata: Metadata = { title: "Group plans" };

/** GRP-04 Events, sign-ups, to-dos and lists. `?view=events|signups|todos|lists`. */
export default function GroupPlanPage({ params, searchParams }: { params: Promise<{ camp: string; groupId: string }>; searchParams: Promise<{ view?: string }> }) {
  return (
    <SectionGate params={params} section="groups">
      {async (ctx) => {
        const base = `/c/${ctx.camp.slug}`;
        const [{ groupId }, { view }] = await Promise.all([params, searchParams]);
        const res = await getGroupPlan(ctx.camp.campId, groupId);
        if (!res.ok) return <GroupLoadError problem={res.problem} base={base} groupId={groupId} what="the group's plans" />;
        const d = res.data;
        return (
          <>
            <GroupHeader campId={ctx.camp.campId} base={base} group={d.group} active="plan" />
            <GroupPlan campId={ctx.camp.campId} timeZone={ctx.camp.timeZone} group={d.group} view={view ?? "events"} events={d.events} signups={d.signups} todos={d.todos} lists={d.lists} members={d.members} />
          </>
        );
      }}
    </SectionGate>
  );
}
