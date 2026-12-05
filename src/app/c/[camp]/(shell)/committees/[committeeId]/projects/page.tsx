import type { Metadata } from "next";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { getCommitteeProjects } from "@/features/committees/api";
import { CommitteeWorkspaceGate } from "@/features/committees/components/Gates";
import { Projects } from "@/features/committees/components/Projects";
import { RetryError } from "@/features/committees/components/RetryError";
import type { Priority } from "@/lib/api/domains/committees/types";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Committee projects" };

type Search = Promise<{ q?: string; priority?: string; ownerId?: string; deadline?: string; archived?: string }>;

/** COM-06 Projects: board and list views. */
export default function ProjectsPage({ params, searchParams }: { params: Promise<{ camp: string; committeeId: string }>; searchParams: Search }) {
  return (
    <CommitteeWorkspaceGate params={params} title="Projects" deniedReason="Projects are for committee members. Ask to join this committee to take part.">
      {async (ws) => {
        const sp = await searchParams;
        const priority = (["low", "medium", "high"] as const).find((p) => p === sp.priority) as Priority | undefined;
        const deadline = (["overdue", "week", "none"] as const).find((d) => d === sp.deadline);
        const query = { q: sp.q || undefined, priority, ownerId: sp.ownerId || undefined, deadline, archived: sp.archived === "true" };
        const res = await getCommitteeProjects(ws.ctx.camp.campId, ws.committee.id, query);
        if (!res.ok) return <RetryError title="We couldn't load projects" description="Try again." requestId={res.problem.requestId} />;
        return (
          <>
            <OfflineBanner />
            <Projects
              campId={ws.ctx.camp.campId}
              committee={ws.committee}
              href={ws.href}
              meId={ws.ctx.me.id}
              today={localDateInZone(new Date(), ws.ctx.camp.timeZone)}
              timeZone={ws.ctx.camp.timeZone}
              projects={res.data.projects}
              members={res.data.members}
              allProjects={res.data.allProjects}
              filtered={Boolean(query.q || priority || query.ownerId || deadline || query.archived)}
            />
          </>
        );
      }}
    </CommitteeWorkspaceGate>
  );
}
