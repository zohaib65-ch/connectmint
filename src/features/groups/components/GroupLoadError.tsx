import { redirect } from "next/navigation";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import type { Problem } from "@/lib/api/problem";

/**
 * Shared failure states for group routes. Invite-only, deleted and other-camp groups share one 404 copy;
 * a non-member on a members-only tab goes back to the group page, which shows the join or request view.
 */
export function GroupLoadError({ problem, base, groupId, what = "this group" }: { problem: Problem; base: string; groupId?: string; what?: string }) {
  if (problem.status === 403 && problem.code === "not_member" && groupId) redirect(`${base}/groups/${groupId}`);
  if (problem.status === 404)
    return <PermissionDenied reason="This group doesn't exist, or you need an invite to see it." backHref={`${base}/groups`} backLabel="Back to groups" />;
  if (problem.status === 403)
    return <PermissionDenied reason={problem.detail ?? "You can't open this group."} backHref={`${base}/groups`} backLabel="Back to groups" />;
  return <ErrorState title={`We couldn't load ${what}`} description="Check your connection and try again." requestId={problem.requestId} />;
}
