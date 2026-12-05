import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { getCommitteeFormOptions } from "@/features/committees/api";
import { CommitteeForm } from "@/features/committees/components/CommitteeForm";
import { CommitteeWorkspaceGate } from "@/features/committees/components/Gates";
import { RetryError } from "@/features/committees/components/RetryError";

export const metadata: Metadata = { title: "Edit committee" };

/** COM-04 Edit committee: chair, co-chair, ADM and COO in scope. */
export default function EditCommitteePage({ params }: { params: Promise<{ camp: string; committeeId: string }> }) {
  return (
    <CommitteeWorkspaceGate params={params} title="Edit committee" requireWorkspace={false}>
      {async (ws) => {
        const c = ws.committee;
        const header = (
          <PageHeader
            title="Edit committee"
            breadcrumbs={[{ label: "Committees", href: `${ws.base}/committees` }, { label: c.name, href: ws.href }, { label: "Edit" }]}
          />
        );
        if (!c.viewer.canEdit)
          return (
            <>
              {header}
              <PermissionDenied reason="Only the chair, co-chair or a camp admin can edit this committee." backHref={ws.href} backLabel="Back to committee" />
            </>
          );
        const res = await getCommitteeFormOptions(ws.ctx.camp.campId, c.id);
        if (!res.ok)
          return (
            <>
              {header}
              <RetryError title="We couldn't load this committee" description="Try again in a moment." requestId={res.problem.requestId} />
            </>
          );
        return (
          <>
            <OfflineBanner />
            {header}
            <CommitteeForm key={c.version} campId={ws.ctx.camp.campId} base={ws.base} options={res.data} committee={c} />
          </>
        );
      }}
    </CommitteeWorkspaceGate>
  );
}
