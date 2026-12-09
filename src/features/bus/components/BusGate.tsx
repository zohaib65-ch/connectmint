import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { PageHeader, type Crumb } from "@/components/layout/PageHeader";
import { TenantDenied } from "@/components/layout/TenantDenied";
import { PlanGate } from "@/components/shared/gating/PlanGate";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import type { BusContext } from "@/lib/api/domains/bus/types";
import type { Problem } from "@/lib/api/problem";
import { can } from "@/lib/permissions/access";
import { resolveCamp, type CampContext } from "@/lib/tenant/resolve";
import { getBusContext } from "../api";
import { BusRetryError } from "./BusClient";

export type BusCtx = CampContext & { base: string; busBase: string; campId: string; timeZone: string; bus: BusContext };

/**
 * Which programme role a screen needs:
 * parent (BUS-01, participant households), enroll (BUS-02, guardians who haven't joined), change (BUS-03),
 * programme (duty, shift, live, channel, manifest: anyone in the programme; the API checks the bus and run),
 * coordinator (BUS-09…16: Bus Duty Coordinator, the assistant or a camp admin).
 */
export type BusNeed = "parent" | "enroll" | "change" | "programme" | "coordinator";

const HIDDEN = "Bus duty isn't part of your household's plan this term.";

/** Where someone lands when they open a screen that isn't theirs (no dead ends). */
export function busHome(base: string, bus: BusContext): string {
  if (bus.busStatus === "participant") return `${base}/bus`;
  if (bus.coordinator) return `${base}/bus/coordinator`;
  if (bus.dutyEligible) return `${base}/bus/duty`;
  if (bus.personnelBusIds[0]) return `${base}/bus/live/${bus.personnelBusIds[0]}`;
  if (bus.guardian && bus.busStatus === "eligible_undecided") return `${base}/bus/enroll`;
  return `${base}/home`;
}

const inProgramme = (b: BusContext) => b.coordinator || b.dutyEligible || b.busStatus === "participant" || b.personnelBusIds.length > 0;

/** Tenant, plan (Plus) and the caller's place in the programme, then the screen. Replaces SectionGate for bus routes. */
export async function BusGate({ params, need, title, children }: { params: Promise<{ camp: string }>; need: BusNeed; title: string; children: (ctx: BusCtx) => ReactNode }) {
  const { camp: slug } = await params;
  const resolution = await resolveCamp(slug);
  if (!resolution.ok) return <TenantDenied resolution={resolution} />;
  const c = resolution.ctx;
  const base = `/c/${c.camp.slug}`;
  if (!c.camp.features.includes("bus")) {
    return (
      <>
        <PageHeader title={title} />
        <PlanGate feature="bus" featureName="Bus duty" features={c.camp.features} isAdmin={can(c.access, "billing.manage")} billingHref={`${base}/admin`}>
          {null}
        </PlanGate>
      </>
    );
  }
  const r = await getBusContext(c.camp.campId);
  if (!r.ok) return <BusProblem base={base} problem={r.problem} title={title} features={c.camp.features} isAdmin={can(c.access, "billing.manage")} />;
  const bus = r.data;
  const ctx: BusCtx = { ...c, base, busBase: `${base}/bus`, campId: c.camp.campId, timeZone: c.camp.timeZone, bus };
  const deny = (reason: string) => (
    <>
      <PageHeader title={title} />
      <PermissionDenied reason={reason} backHref={`${base}/home`} backLabel="Go to Home" />
    </>
  );

  if (need === "enroll") {
    if (!bus.guardian) return deny("Only a guardian in your household can enroll children in bus duty.");
    if (bus.busStatus === "not_eligible") return deny("Bus duty is for households with school-age children.");
    if (bus.busStatus === "participant") redirect(`${base}/bus/enrollment/change`);
    return <>{children(ctx)}</>;
  }
  if (!inProgramme(bus)) {
    if (bus.guardian && bus.busStatus === "eligible_undecided") redirect(`${base}/bus/enroll`);
    return deny(HIDDEN);
  }
  if (need === "parent" && bus.busStatus !== "participant") redirect(busHome(base, bus));
  if (need === "change") {
    if (bus.busStatus !== "participant") redirect(busHome(base, bus));
    if (!bus.guardian) return deny("Only a guardian in your household can change bus enrollment.");
  }
  if (need === "coordinator" && !bus.coordinator) return deny("The coordinator pages are for bus coordinators and camp admins.");
  return <>{children(ctx)}</>;
}

/** A failed loader: 403/404 denied, 423 PlanGate, otherwise ErrorState with "Try again". */
export function BusProblem({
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
  return (
    <>
      {header ? <PageHeader title={title} breadcrumbs={breadcrumbs} /> : null}
      {problem.status === 403 ? (
        <PermissionDenied reason={problem.detail ?? denied ?? HIDDEN} backHref={backHref ?? `${base}/home`} backLabel={backLabel ?? "Go to Home"} />
      ) : problem.status === 404 ? (
        <PermissionDenied variant="tenant" backHref={backHref ?? `${base}/bus`} backLabel={backLabel ?? "Go to Bus duty"} />
      ) : problem.status === 423 ? (
        <PlanGate
          feature={((problem as { feature?: string }).feature ?? "bus") as never}
          featureName={(problem as { feature?: string }).feature === "ai" ? "Bus Duty Assistant" : "Bus duty"}
          features={features}
          isAdmin={isAdmin}
          billingHref={`${base}/admin`}
        >
          {null}
        </PlanGate>
      ) : (
        <BusRetryError title={errorTitle ?? "We couldn't load this page"} description="Check your connection and try again." requestId={problem.requestId} />
      )}
    </>
  );
}

/** Shorthand for pages: the problem with this context's plan and admin flags. */
export function busProblem(ctx: BusCtx, problem: Problem, title: string, extra: { breadcrumbs?: Crumb[]; errorTitle?: string; denied?: string; header?: boolean } = {}) {
  return <BusProblem base={ctx.base} problem={problem} title={title} features={ctx.camp.features} isAdmin={can(ctx.access, "billing.manage")} {...extra} />;
}
