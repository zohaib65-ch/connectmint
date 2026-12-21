import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { BrandLogo } from "@/components/layout/BrandLogo";
import type { NavItem } from "@/components/layout/nav";
import { api, ApiError, mock } from "@/lib/api";
import { getSession } from "@/lib/auth/session";
import { getHousehold } from "../api";
import { can, planLabel, roleLabel } from "../labels";
import { HouseholdShell, type ShellHousehold } from "./HouseholdShell";
import { TrialBanner } from "./HouseholdBits";

/** Loads the signed-in person, their households and this household, then renders the HomeConnect shell. */
export async function HouseholdShellLoader({ params, children }: { params: Promise<{ household: string }>; children: ReactNode }) {
  const { household: id } = await params;
  const session = await getSession();
  if (!session.token) redirect(`/login?next=/homeconnect/${encodeURIComponent(id)}`);
  let me;
  try {
    me = await api.me(session);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect(`/login?next=/homeconnect/${encodeURIComponent(id)}`);
    throw e;
  }
  const [hr, wr] = await Promise.all([getHousehold(id), api.myWorkspaces(session).catch(() => null)]);
  if (!hr.ok) {
    // Not a member (404) or an error: the page renders the neutral denial or the error state without household chrome.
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
  const h = hr.data;
  const base = `/homeconnect/${h.slug}`;
  const toShell = (x: { id: string; slug: string; name: string; plan: keyof typeof planLabel; role: keyof typeof roleLabel }): ShellHousehold => ({ id: x.id, slug: x.slug, name: x.name, planLabel: planLabel[x.plan], roleLabel: roleLabel[x.role] });
  const current = toShell({ id: h.id, slug: h.slug, name: h.name, plan: h.subscription.plan, role: h.viewer.role });
  const workspaces = wr ?? [{ kind: "household" as const, id: h.id, name: h.name, href: base, roleLabel: current.roleLabel, detail: "HomeConnect" }];
  const lite = h.subscription.plan === "lite";

  // Full HomeConnect screens show for every role that can use them; a Lite household sees the upgrade gate there.
  const staffSide = can(h, "staff.manage") || can(h, "staff.message");
  const nav: NavItem[] = [
    { label: "Overview", href: base, icon: "overview" },
    { label: "Tasks", href: `${base}/tasks`, icon: "duty" },
    ...(can(h, "groceries.approve") || can(h, "budgets.view") ? [{ label: "Groceries", href: `${base}/groceries`, icon: "groceries" as const }] : []),
    { label: "Meals", href: `${base}/meals`, icon: "meals" },
    ...(staffSide ? [{ label: "Staff", href: `${base}/staff`, icon: "users" as const }] : []),
    ...(can(h, "staff.manage") && !lite ? [{ label: "Find staff", href: `${base}/hiring`, icon: "hiring" as const }] : []),
    ...(can(h, "staff.manage") ? [{ label: "Attendance and leave", href: `${base}/attendance`, icon: "attendance" as const }] : []),
    ...(can(h, "tasks.manage") ? [{ label: "Checklists", href: `${base}/checklists`, icon: "checklists" as const }] : []),
    ...(can(h, "payroll.view") ? [{ label: "Payroll", href: `${base}/payroll`, icon: "payroll" as const }] : []),
    ...(can(h, "budgets.view") ? [{ label: "Budgets", href: `${base}/budgets`, icon: "budgets" as const }] : []),
    ...(can(h, "maintenance.view") ? [{ label: "Maintenance", href: `${base}/maintenance`, icon: "maintenance" as const }] : []),
    ...(can(h, "staff.manage") ? [{ label: "Rewards", href: `${base}/rewards`, icon: "rewards" as const }] : []),
    ...(can(h, "assistant.use") ? [{ label: "Household Assistant", href: `${base}/assistant`, icon: "assistant" as const }] : []),
    { label: "Properties", href: `${base}/properties`, icon: "facilities" },
    { label: "Family", href: `${base}/members`, icon: "committees" },
    ...(h.origin === "standalone" ? [{ label: "Services", href: `${base}/services`, icon: "requests" as const }] : []),
    ...(h.origin === "standalone" ? [{ label: "CampConnect", href: `${base}/campconnect`, icon: "link" as const }] : []),
    ...(h.origin === "standalone" ? [{ label: "Integrations", href: `${base}/integrations`, icon: "permissions" as const }] : []),
  ];
  nav.push({ label: "Notifications", href: `${base}/notifications`, icon: "notifications" }, { label: "Security", href: `${base}/security`, icon: "security" });
  if (can(h, "billing.manage")) nav.push(lite ? { label: "Upgrade", href: `${base}/upgrade`, icon: "household" } : { label: "Plan and billing", href: `${base}/billing`, icon: "billing" });

  return (
    <HouseholdShell
      current={current}
      workspaces={workspaces}
      nav={nav}
      mobileNav={nav.slice(0, 5)}
      user={{ name: me.name, email: me.email }}
      demoAccounts={mock?.demoAccounts() ?? null}
      banner={<TrialBanner household={h} />}
    >
      {children}
    </HouseholdShell>
  );
}
