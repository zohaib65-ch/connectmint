import type { Metadata } from "next";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { getCommitteeMembers } from "@/features/committees/api";
import { CommitteeWorkspaceGate } from "@/features/committees/components/Gates";
import { Members } from "@/features/committees/components/Members";
import { RetryError } from "@/features/committees/components/RetryError";

export const metadata: Metadata = { title: "Committee members" };

type Search = Promise<{ q?: string; role?: string }>;

/** COM-05 Members and membership audit. */
export default function MembersPage({ params, searchParams }: { params: Promise<{ camp: string; committeeId: string }>; searchParams: Search }) {
  return (
    <CommitteeWorkspaceGate params={params} title="Members" deniedReason="Only committee members can see the member list.">
      {async (ws) => {
        const sp = await searchParams;
        const res = await getCommitteeMembers(ws.ctx.camp.campId, ws.committee.id, ws.committee.viewer.canManageMembers, { q: sp.q, role: sp.role });
        if (!res.ok) return <RetryError title="We couldn't load members" description="Try again." requestId={res.problem.requestId} />;
        return (
          <>
            <OfflineBanner />
            <Members
              campId={ws.ctx.camp.campId}
              committee={ws.committee}
              meId={ws.ctx.me.id}
              members={res.data.members.items}
              requests={res.data.requests}
              audit={res.data.audit}
              timeZone={ws.ctx.camp.timeZone}
            />
          </>
        );
      }}
    </CommitteeWorkspaceGate>
  );
}
