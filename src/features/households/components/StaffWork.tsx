// M3 Batch 4 Household Staff workspace (server side): the shell for /homeconnect/work/[household] and the gate every
// staff page uses. A staff member signs in with the login their employer sent (Batch 2 invitation) and sees only their
// own assigned work in the household in the URL; switching households changes the URL. The HomeConnect Lite staff
// screens are reused through the household's scope "hh:<id>", so check-ins and checklist ticks queue offline the same way.

import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { BriefcaseIcon } from "lucide-react";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { PageHeader, type Crumb } from "@/components/layout/PageHeader";
import type { NavItem } from "@/components/layout/nav";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { HcRetryError } from "@/features/home-connect/components/HcClient";
import type { StaffUiCtx } from "@/features/home-connect/components/StaffScreens";
import { fmtDate, jobRoleLabel } from "@/features/home-connect/labels";
import { api, ApiError, mock } from "@/lib/api";
import type { StaffWorkplace } from "@/lib/api/domains/households/types";
import type { Problem } from "@/lib/api/problem";
import { standaloneScope } from "@/lib/api/scope";
import { getSession } from "@/lib/auth/session";
import { getStaffWorkplaces } from "../api";
import { HouseholdShell } from "./HouseholdShell";

export const STAFF_ONLY = "This workspace is for household staff. Sign in with the staff login your employer sent you.";
const NOT_YOUR_WORK = "You don’t work for this household, or the link is wrong. Open one of the households you work for instead.";

export function workNav(slug: string): NavItem[] {
  const b = `/homeconnect/work/${slug}`;
  return [
    { label: "Today", href: b, icon: "today" },
    { label: "Schedule", href: `${b}/schedule`, icon: "calendar" },
    { label: "Messages", href: `${b}/messages`, icon: "messages" },
    { label: "Requests", href: `${b}/requests`, icon: "requests" },
    { label: "Profile", href: `${b}/profile`, icon: "profile" },
  ];
}

function Plain({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-svh bg-background">
      <header className="flex h-16 items-center border-b bg-card px-4 md:px-6">
        <BrandLogo className="h-9" />
      </header>
      <main id="main" className="w-full px-4 pt-6 pb-10 md:px-6 lg:px-8">
        {children}
      </main>
    </div>
  );
}

/** Signed-in person, their workplaces and this one, then the shell with Today, Schedule, Messages, Requests, Profile. */
export async function StaffWorkShellLoader({ params, children }: { params: Promise<{ household: string }>; children: ReactNode }) {
  const { household: slug } = await params;
  const session = await getSession();
  const next = `/login?next=/homeconnect/work/${encodeURIComponent(slug)}`;
  if (!session.token) redirect(next);
  let me;
  try {
    me = await api.me(session);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect(next);
    throw e;
  }
  const [r, wr] = await Promise.all([getStaffWorkplaces(), api.myWorkspaces(session).catch(() => null)]);
  const current = r.ok ? r.data.find((w) => w.slug === slug && w.status !== "ended") : undefined;
  if (!r.ok || !current) return <Plain>{children}</Plain>;
  const toShell = (w: StaffWorkplace) => ({ id: w.householdId, slug: w.slug, name: w.name, planLabel: w.jobTitle ?? jobRoleLabel[w.jobRole], roleLabel: w.status === "on_leave" ? "On leave" : "Staff" });
  const nav = workNav(slug);
  return (
    <HouseholdShell
      staff
      current={toShell(current)}
      workspaces={wr ?? r.data.filter((w) => w.status !== "ended").map((w) => ({ kind: "household" as const, id: `staff_${w.householdId}`, name: w.name, href: `/homeconnect/work/${w.slug}`, roleLabel: "Staff", detail: w.jobTitle ?? jobRoleLabel[w.jobRole] }))}
      nav={nav} mobileNav={nav} user={{ name: me.name, email: me.email }} demoAccounts={mock?.demoAccounts() ?? null}>
      {children}
    </HouseholdShell>
  );
}

export type WorkCtx = {
  workplace: StaffWorkplace;
  /** Households the person works for now (the switcher and the combined calendar). */
  active: StaffWorkplace[];
  /** "hh:<householdId>": the HomeConnect staff methods' scope for this household. */
  scope: string;
  base: string;
  ui: StaffUiCtx;
};

/** The person works for the household in the URL (active), or the page explains why not. */
export async function StaffWorkGate({ params, title, children }: { params: Promise<{ household: string }>; title: string; children: (ctx: WorkCtx) => ReactNode }) {
  const { household: slug } = await params;
  const r = await getStaffWorkplaces();
  if (!r.ok) {
    if (r.problem.status === 401) redirect(`/login?next=/homeconnect/work/${encodeURIComponent(slug)}`);
    return <WorkProblem problem={r.problem} title={title} base="/homeconnect/work" />;
  }
  const w = r.data.find((x) => x.slug === slug);
  if (!w)
    return (
      <>
        <PageHeader title={title} />
        <PermissionDenied reason={r.data.length ? NOT_YOUR_WORK : STAFF_ONLY} backHref="/homeconnect/work" backLabel="Go to my work" />
      </>
    );
  if (w.status === "ended")
    return (
      <>
        <PageHeader title={title} />
        <EmptyState
          icon={BriefcaseIcon}
          title={`Your work with ${w.name} has ended`}
          description={`It ended${w.endDate ? ` on ${fmtDate(w.endDate, "long")}` : ""}. Its tasks, groceries, calendar and messages are no longer shown.`}
          action={<ButtonLink href="/homeconnect/work" variant="outline">Go to my work</ButtonLink>}
        />
      </>
    );
  const base = `/homeconnect/work/${w.slug}`;
  const active = r.data.filter((x) => x.status !== "ended");
  const scope = standaloneScope(w.householdId);
  return (
    <>
      {children({
        workplace: w,
        active,
        scope,
        base,
        ui: { campId: scope, base, staffBase: base, currency: w.currency, householdIds: [w.householdId], q: "", taskBase: `${base}/tasks`, messagesHref: `${base}/messages` },
      })}
    </>
  );
}

/** A failed staff loader: 403 with the server's reason (for example the work ended), 404 neutral, otherwise retry. */
export function WorkProblem({ problem, title, base, breadcrumbs, header = true }: { problem: Problem; title: string; base: string; breadcrumbs?: Crumb[]; header?: boolean }) {
  return (
    <>
      {header ? <PageHeader title={title} breadcrumbs={breadcrumbs} /> : null}
      {problem.status === 403 ? (
        <PermissionDenied reason={problem.detail ?? STAFF_ONLY} backHref={base} backLabel="Go back" />
      ) : problem.status === 404 ? (
        <PermissionDenied reason={NOT_YOUR_WORK} backHref="/homeconnect/work" backLabel="Go to my work" />
      ) : (
        <HcRetryError title="We couldn’t load this page" description="Check your connection and try again." requestId={problem.requestId} />
      )}
    </>
  );
}
