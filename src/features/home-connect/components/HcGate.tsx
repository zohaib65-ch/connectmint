import type { ReactNode } from "react";
import { BriefcaseIcon } from "lucide-react";
import { redirect } from "next/navigation";
import { PageHeader, type Crumb } from "@/components/layout/PageHeader";
import { TenantDenied } from "@/components/layout/TenantDenied";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { PlanGate } from "@/components/shared/gating/PlanGate";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import type { Employer, HouseholdSummary } from "@/lib/api/domains/home-connect/types";
import type { Problem } from "@/lib/api/problem";
import { can } from "@/lib/permissions/access";
import { resolveCamp, type CampContext } from "@/lib/tenant/resolve";
import { getHcSummary, getStaffEmployers } from "../api";
import { fmtDate } from "../labels";
import { HcRetryError } from "./HcClient";

export const PRIVATE = "HomeConnect is private to each household. Only adults in the household can open it.";
export const STAFF_ONLY = "This workspace is for household staff.";

export type HcCtx = CampContext & {
  base: string;
  hcBase: string;
  campId: string;
  timeZone: string;
  currency: string;
  householdId: string;
  summary: HouseholdSummary;
  manager: boolean;
  isAdmin: boolean;
};

export type StaffCtx = CampContext & {
  base: string;
  staffBase: string;
  campId: string;
  timeZone: string;
  currency: string;
  employers: Employer[];
  active: Employer[];
  employer: Employer;
};

function planLocked(c: CampContext, title: string) {
  const base = `/c/${c.camp.slug}`;
  return (
    <>
      <PageHeader title={title} />
      <PlanGate feature="home_connect" featureName="HomeConnect" features={c.camp.features} isAdmin={can(c.access, "billing.manage")} billingHref={`${base}/admin`}>
        {null}
      </PlanGate>
    </>
  );
}

/** Where staff land when they open a household-only screen. */
export type StaffFallback = "groceries" | "meals" | "deny";

/**
 * Tenant, plan (Plus), then the caller's own household. Other households, staff and admins without a household role
 * get the private-household denial (staff are sent to their workspace where a matching screen exists).
 */
export async function HcGate({
  params,
  title,
  staff = "deny",
  children,
}: {
  params: Promise<{ camp: string }>;
  title: string;
  staff?: StaffFallback;
  children: (ctx: HcCtx) => ReactNode;
}) {
  const { camp: slug } = await params;
  const resolution = await resolveCamp(slug);
  if (!resolution.ok) return <TenantDenied resolution={resolution} />;
  const c = resolution.ctx;
  const base = `/c/${c.camp.slug}`;
  if (!c.camp.features.includes("home_connect")) return planLocked(c, title);
  const grant = c.access.permissions.find((p) => p.key === "household.manage" && p.scope.type === "household");
  if (!grant || grant.scope.type !== "household") {
    if (can(c.access, "staff.workspace") && staff !== "deny") redirect(`${base}/staff/${staff}`);
    return (
      <>
        <PageHeader title={title} />
        <PermissionDenied reason={PRIVATE} backHref={`${base}/home`} backLabel="Go to Home" />
      </>
    );
  }
  const r = await getHcSummary(c.camp.campId);
  const isAdmin = can(c.access, "billing.manage");
  if (!r.ok) return <HcProblem base={base} problem={r.problem} title={title} features={c.camp.features} isAdmin={isAdmin} />;
  const ctx: HcCtx = {
    ...c,
    base,
    hcBase: `${base}/home-connect`,
    campId: c.camp.campId,
    timeZone: c.camp.timeZone,
    currency: c.camp.currency,
    householdId: grant.scope.id,
    summary: r.data,
    manager: r.data.viewerRole === "manager",
    isAdmin,
  };
  return <>{children(ctx)}</>;
}

/**
 * Tenant, plan, the staff workspace role and the caller's employers. `?household=` picks the employer; with none
 * active the workspace explains why (no household yet, or the work ended).
 */
export async function StaffGate({
  params,
  household,
  title,
  children,
}: {
  params: Promise<{ camp: string }>;
  household?: string;
  title: string;
  children: (ctx: StaffCtx) => ReactNode;
}) {
  const { camp: slug } = await params;
  const resolution = await resolveCamp(slug);
  if (!resolution.ok) return <TenantDenied resolution={resolution} />;
  const c = resolution.ctx;
  const base = `/c/${c.camp.slug}`;
  if (!c.camp.features.includes("home_connect")) return planLocked(c, title);
  if (!can(c.access, "staff.workspace")) {
    return (
      <>
        <PageHeader title={title} />
        <PermissionDenied reason={STAFF_ONLY} backHref={`${base}/home`} backLabel="Go to Home" />
      </>
    );
  }
  const r = await getStaffEmployers(c.camp.campId);
  const isAdmin = can(c.access, "billing.manage");
  if (!r.ok) return <HcProblem base={base} problem={r.problem} title={title} features={c.camp.features} isAdmin={isAdmin} denied={STAFF_ONLY} />;
  const employers = r.data;
  const active = employers.filter((e) => e.employment.status !== "ended");
  if (!active.length) {
    const ended = employers.find((e) => e.employment.status === "ended");
    return (
      <>
        <PageHeader title={title} />
        <EmptyState
          icon={BriefcaseIcon}
          title={ended ? "Your work with this household has ended" : "You’re not working for a household yet"}
          description={
            ended
              ? `Your work with House ${ended.houseNumber} ended${ended.employment.endDate ? ` on ${fmtDate(ended.employment.endDate, "long")}` : ""}. Its tasks, groceries and calendar are no longer shown.`
              : "When a household adds you as staff, your checklist, tasks and work calendar appear here."
          }
          action={<ButtonLink href={`${base}/messages`} variant="outline">Open messages</ButtonLink>}
        />
      </>
    );
  }
  const employer = active.find((e) => e.householdId === household) ?? active[0]!;
  return (
    <>
      {children({ ...c, base, staffBase: `${base}/staff`, campId: c.camp.campId, timeZone: c.camp.timeZone, currency: c.camp.currency, employers, active, employer })}
    </>
  );
}

/** A failed loader: 403 denied with the server's reason, 404 neutral, 423 PlanGate, otherwise ErrorState. */
export function HcProblem({
  base,
  problem,
  title,
  breadcrumbs,
  denied,
  features,
  isAdmin,
  errorTitle,
  backHref,
  backLabel,
  header = true,
}: {
  base: string;
  problem: Problem;
  title: string;
  breadcrumbs?: Crumb[];
  denied?: string;
  features: readonly string[];
  isAdmin: boolean;
  errorTitle?: string;
  backHref?: string;
  backLabel?: string;
  header?: boolean;
}) {
  const feature = (problem as { feature?: string }).feature;
  return (
    <>
      {header ? <PageHeader title={title} breadcrumbs={breadcrumbs} /> : null}
      {problem.status === 403 ? (
        <PermissionDenied reason={problem.detail ?? denied ?? PRIVATE} backHref={backHref ?? `${base}/home`} backLabel={backLabel ?? "Go to Home"} />
      ) : problem.status === 404 ? (
        <PermissionDenied variant="tenant" backHref={backHref ?? `${base}/home`} backLabel={backLabel ?? "Go to Home"} />
      ) : problem.status === 423 ? (
        <PlanGate
          feature={(feature ?? "home_connect") as never}
          featureName={feature === "ai" ? "Household Assistant" : "HomeConnect"}
          features={features}
          isAdmin={isAdmin}
          billingHref={`${base}/admin`}
        >
          {null}
        </PlanGate>
      ) : (
        <HcRetryError title={errorTitle ?? "We couldn’t load this page"} description="Check your connection and try again." requestId={problem.requestId} />
      )}
    </>
  );
}

export function hcProblem(ctx: HcCtx | StaffCtx, problem: Problem, title: string, extra: { breadcrumbs?: Crumb[]; errorTitle?: string; denied?: string; header?: boolean; backHref?: string; backLabel?: string } = {}) {
  return <HcProblem base={ctx.base} problem={problem} title={title} features={ctx.camp.features} isAdmin={can(ctx.access, "billing.manage")} {...extra} />;
}

/** The client context staff screens share: the household query string keeps the chosen employer across tabs. */
export function staffUi(ctx: StaffCtx) {
  return {
    campId: ctx.campId,
    base: ctx.base,
    staffBase: ctx.staffBase,
    currency: ctx.currency,
    householdIds: ctx.active.map((e) => e.householdId),
    q: ctx.active.length > 1 ? `?household=${ctx.employer.householdId}` : "",
  };
}
