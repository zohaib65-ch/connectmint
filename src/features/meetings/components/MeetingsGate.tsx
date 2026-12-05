import type { ReactNode } from "react";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { CommitteeWorkspaceGate } from "@/features/committees";
import type { Problem } from "@/lib/api/problem";
import type { CampContext } from "@/lib/tenant/resolve";
import { RetryError } from "./common";

export type MeetingsCtx = CampContext & { base: string; committeeId: string; committeeHref: string };

/**
 * Committee workspace sub-pages (COM-08 to COM-12) render inside the Committees workspace layout (header and
 * tabs). The Committees gate resolves the camp, the section and the committee, and denies non-members with the
 * screen's copy; the meetings API answers then decide the remaining role states.
 */
export async function MeetingsGate({
  params,
  title,
  deniedReason,
  children,
}: {
  params: Promise<{ camp: string; committeeId: string }>;
  title: string;
  deniedReason: string;
  children: (ctx: MeetingsCtx) => ReactNode;
}) {
  return (
    <CommitteeWorkspaceGate params={params} title={title} deniedReason={deniedReason}>
      {(ws) => children({ ...ws.ctx, base: ws.base, committeeId: ws.committee.id, committeeHref: ws.href })}
    </CommitteeWorkspaceGate>
  );
}

/** The shared answer for a failed load: 403 role denial with the screen's copy, 404 unknown item, else retry. */
export function LoadFailure({ problem, denied, errorTitle, backHref, backLabel = "Back to committee" }: { problem: Problem; denied: string; errorTitle: string; backHref: string; backLabel?: string }) {
  if (problem.status === 403)
    return <PermissionDenied reason={problem.code === "out_of_scope" ? (problem.detail ?? denied) : denied} backHref={backHref} backLabel={backLabel} />;
  if (problem.status === 404) return <PermissionDenied reason="This item doesn't exist or isn't shared with you." backHref={backHref} backLabel={backLabel} />;
  return <RetryError title={errorTitle} requestId={problem.requestId} />;
}
