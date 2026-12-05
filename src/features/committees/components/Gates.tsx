import type { ReactNode } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { TenantDenied } from "@/components/layout/TenantDenied";
import { PlanGate } from "@/components/shared/gating/PlanGate";
import { RetryError } from "./RetryError";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { can } from "@/lib/permissions/access";
import { resolveCamp, type CampContext } from "@/lib/tenant/resolve";
import { loadCommitteeWorkspace, type CommitteeWorkspace } from "../api";

export const RESIDENTS_ONLY = "Committees are for camp residents. Your account doesn't include resident access.";

function SectionDenied({ ctx, title }: { ctx: CampContext; title: string }) {
  const base = `/c/${ctx.camp.slug}`;
  if (!ctx.camp.features.includes("committees.basic"))
    return (
      <>
        <PageHeader title={title} />
        <PlanGate
          feature="committees.basic"
          featureName="Committees"
          features={ctx.camp.features}
          isAdmin={can(ctx.access, "billing.manage")}
          billingHref={`${base}/admin`}
        >
          {null}
        </PlanGate>
      </>
    );
  return (
    <>
      <PageHeader title={title} />
      <PermissionDenied reason={RESIDENTS_ONLY} backHref={`${base}/home`} backLabel="Go to Home" />
    </>
  );
}

/** COM-01, COM-02: tenant, resident role and plan checks for the camp-level committee pages. */
export async function CommitteesGate({
  params,
  title,
  children,
}: {
  params: Promise<{ camp: string }>;
  title: string;
  children: (ctx: CampContext & { base: string }) => ReactNode;
}) {
  const { camp: slug } = await params;
  const resolution = await resolveCamp(slug);
  if (!resolution.ok) return <TenantDenied resolution={resolution} />;
  const { ctx } = resolution;
  if (!ctx.access.roles.some((r) => r.role === "resident") || !ctx.camp.features.includes("committees.basic"))
    return <SectionDenied ctx={ctx} title={title} />;
  return <>{children({ ...ctx, base: `/c/${ctx.camp.slug}` })}</>;
}

/**
 * Gate for pages inside a committee workspace. `requireWorkspace` pages (members, projects, meetings, …) deny
 * non-members with `deniedReason`. A missing committee or another camp's committee renders the 404 denial.
 */
export async function CommitteeWorkspaceGate({
  params,
  title,
  requireWorkspace = true,
  deniedReason = "Only committee members can open this page.",
  children,
}: {
  params: Promise<{ camp: string; committeeId: string }>;
  title: string;
  requireWorkspace?: boolean;
  deniedReason?: string;
  children: (ws: CommitteeWorkspace) => ReactNode;
}) {
  const { camp, committeeId } = await params;
  const r = await loadCommitteeWorkspace(camp, committeeId);
  if (!r.ok) {
    if (r.kind === "tenant") return <TenantDenied resolution={r.resolution} />;
    if (r.kind === "section") return <SectionDenied ctx={r.ctx} title={title} />;
    const back = `/c/${r.ctx.camp.slug}/committees`;
    if (r.problem.status === 404 || r.problem.status === 403)
      return <PermissionDenied reason="You don't have access to this committee." backHref={back} backLabel="Back to committees" />;
    return <RetryError title="We couldn't load this committee" description="Try again in a moment." requestId={r.problem.requestId} />;
  }
  if (requireWorkspace && !r.ws.canOpenWorkspace)
    return <PermissionDenied reason={deniedReason} backHref={r.ws.href} backLabel="Back to committee" />;
  return <>{children(r.ws)}</>;
}
