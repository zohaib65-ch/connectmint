import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { getCommitteeProject } from "@/features/committees/api";
import { CommitteeWorkspaceGate } from "@/features/committees/components/Gates";
import { ProjectDetail } from "@/features/committees/components/ProjectDetail";
import { RetryError } from "@/features/committees/components/RetryError";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Project" };

type Params = Promise<{ camp: string; committeeId: string; projectId: string }>;

/** COM-07 Project detail. */
export default function ProjectPage({ params }: { params: Params }) {
  return (
    <CommitteeWorkspaceGate params={params} title="Project" deniedReason="Projects are for committee members. Ask to join this committee to take part.">
      {async (ws) => {
        const { projectId } = await params;
        const res = await getCommitteeProject(ws.ctx.camp.campId, ws.committee.id, projectId);
        const crumbs = [
          { label: ws.committee.name, href: ws.href },
          { label: "Projects", href: `${ws.href}/projects` },
        ];
        if (!res.ok) {
          return (
            <>
              <PageHeader title="Project" breadcrumbs={[...crumbs, { label: "Project" }]} />
              {res.problem.status === 404 || res.problem.status === 403 ? (
                <PermissionDenied reason="You don't have access to this project." backHref={`${ws.href}/projects`} backLabel="Back to projects" />
              ) : (
                <RetryError title="We couldn't load this project" description="Try again." requestId={res.problem.requestId} />
              )}
            </>
          );
        }
        const d = res.data;
        return (
          <>
            <OfflineBanner />
            <PageHeader title={d.project.title} breadcrumbs={[...crumbs, { label: d.project.title }]} />
            <ProjectDetail
              key={d.project.version}
              campId={ws.ctx.camp.campId}
              committeeId={ws.committee.id}
              href={ws.href}
              meId={ws.ctx.me.id}
              today={localDateInZone(new Date(), ws.ctx.camp.timeZone)}
              timeZone={ws.ctx.camp.timeZone}
              project={d.project}
              activity={d.activity}
              members={d.members}
              siblings={d.siblings}
              committeeActive={ws.committee.status === "active"}
            />
          </>
        );
      }}
    </CommitteeWorkspaceGate>
  );
}
