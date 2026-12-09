import type { Metadata } from "next";
import { SectionGate } from "@/components/layout/SectionGate";
import { getGroupMedia } from "@/features/groups/api";
import { GroupHeader } from "@/features/groups/components/GroupHeader";
import { GroupLoadError } from "@/features/groups/components/GroupLoadError";
import { GroupMediaView } from "@/features/groups/components/GroupMediaView";

export const metadata: Metadata = { title: "Group media" };

/** GRP-05 Media, files and links. `?kind=files|links`. */
export default function GroupMediaPage({ params, searchParams }: { params: Promise<{ camp: string; groupId: string }>; searchParams: Promise<{ kind?: string }> }) {
  return (
    <SectionGate params={params} section="groups">
      {async (ctx) => {
        const base = `/c/${ctx.camp.slug}`;
        const [{ groupId }, sp] = await Promise.all([params, searchParams]);
        const kind = sp.kind === "files" || sp.kind === "links" ? sp.kind : "media";
        const res = await getGroupMedia(ctx.camp.campId, groupId, kind);
        if (!res.ok) return <GroupLoadError problem={res.problem} base={base} groupId={groupId} what="shared media" />;
        return (
          <>
            <GroupHeader campId={ctx.camp.campId} base={base} group={res.data.group} active="media" />
            <GroupMediaView key={kind} campId={ctx.camp.campId} groupId={groupId} href={`${base}/groups/${groupId}/media`} timeZone={ctx.camp.timeZone} kind={kind} items={res.data.items} />
          </>
        );
      }}
    </SectionGate>
  );
}
