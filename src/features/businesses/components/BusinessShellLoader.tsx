import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { BrandLogo } from "@/components/layout/BrandLogo";
import type { NavItem } from "@/components/layout/nav";
import type { Business } from "@/lib/api/domains/businesses/types";
import { api, ApiError, mock } from "@/lib/api";
import { getSession } from "@/lib/auth/session";
import { getBusiness, getMyWorkspaces, selectedLocation } from "../api";
import { can, moduleOn, planLabel, roleLabel } from "../labels";
import { BusinessBanner } from "./BusinessBits";
import { BusinessShell } from "./BusinessShell";

/**
 * Navigation follows the role and the switched-on modules: Overview, Schedule, Tasks, Team, Clients, Bookings,
 * Finance, Reports, Messages, Settings. A Customer Portal user sees only their portal.
 */
export function businessNav(b: Business, unread = 0): NavItem[] {
  const base = `/business/${b.slug}`;
  if (b.viewer.role === "customer")
    return [
      { label: "My portal", href: `${base}/portal`, icon: "overview" },
      ...(moduleOn(b, "invoicing") || moduleOn(b, "bookings") ? [{ label: "Quotes", href: `${base}/portal/quotes`, icon: "duty" as const }] : []),
      ...(moduleOn(b, "invoicing") ? [{ label: "Invoices", href: `${base}/portal/invoices`, icon: "finance" as const }] : []),
      ...(moduleOn(b, "bookings") ? [{ label: "Request a service", href: `${base}/portal/request`, icon: "calendar" as const }] : []),
    ];
  return [
    { label: "Overview", href: base, icon: "overview" },
    ...(moduleOn(b, "scheduling") && can(b, "schedule.view") ? [{ label: "Schedule", href: `${base}/schedule`, icon: "attendance" as const }] : []),
    ...(moduleOn(b, "tasks") && can(b, "tasks.view") ? [{ label: "Tasks", href: `${base}/tasks`, icon: "duty" as const }] : []),
    ...(can(b, "team.view") ? [{ label: "Team", href: `${base}/team`, icon: "users" as const }] : [{ label: "My profile", href: `${base}/team/${b.viewer.memberId}`, icon: "profile" as const }]),
    ...(moduleOn(b, "clients") && can(b, "clients.view") ? [{ label: "Clients", href: `${base}/clients`, icon: "directory" as const }] : []),
    ...(moduleOn(b, "bookings") && can(b, "bookings.view") ? [{ label: "Bookings", href: `${base}/bookings`, icon: "calendar" as const }] : []),
    ...(moduleOn(b, "invoicing") && can(b, "finance.view")
      ? [{ label: "Finance", href: `${base}/finance`, icon: "finance" as const }]
      : (moduleOn(b, "invoicing") || moduleOn(b, "bookings")) && can(b, "bookings.manage")
        ? [{ label: "Finance", href: `${base}/finance/quotes`, icon: "finance" as const }]
        : []),
    ...(can(b, "bookings.view") ? [{ label: "Marketplace", href: `${base}/marketplace`, icon: "requests" as const }] : []),
    ...(b.industry === "Transport" && can(b, "bookings.view") ? [{ label: "Transport", href: `${base}/transport`, icon: "bus" as const }] : []),
    ...(can(b, "bookings.view") ? [{ label: "Integrations", href: `${base}/integrations`, icon: "link" as const }] : []),
    ...(moduleOn(b, "inventory") && can(b, "inventory.view") ? [{ label: "Inventory", href: `${base}/inventory`, icon: "checklists" as const }] : []),
    ...(can(b, "documents.view") ? [{ label: "Compliance", href: `${base}/compliance`, icon: "documents" as const }] : []),
    ...(moduleOn(b, "reports") && can(b, "reports.view") ? [{ label: "Reports", href: `${base}/reports`, icon: "reports" as const }] : []),
    ...(moduleOn(b, "ai") ? [{ label: "Assistant", href: `${base}/assistant`, icon: "assistant" as const }] : []),
    ...(moduleOn(b, "messaging") && can(b, "messages.use") ? [{ label: "Messages", href: `${base}/messages`, icon: "messages" as const, badge: unread || undefined }] : []),
    ...(moduleOn(b, "automation") && can(b, "workspace.manage") ? [{ label: "Automation", href: `${base}/automation`, icon: "requests" as const }] : []),
    { label: "Notifications", href: `${base}/notifications`, icon: "notifications" },
    { label: "Security", href: `${base}/security`, icon: "security" },
    { label: "Settings", href: `${base}/settings${can(b, "workspace.manage") ? "" : "/locations"}`, icon: "settings" },
  ];
}

/** Loads the signed-in person, their workspaces and this business, then renders the BusinessConnect shell. */
export async function BusinessShellLoader({ params, children }: { params: Promise<{ slug: string }>; children: ReactNode }) {
  const { slug } = await params;
  const session = await getSession();
  const next = `/login?next=/business/${encodeURIComponent(slug)}`;
  if (!session.token) redirect(next);
  let me;
  try {
    me = await api.me(session);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect(next);
    throw e;
  }
  const [br, wr] = await Promise.all([getBusiness(slug), getMyWorkspaces()]);
  if (!br.ok) {
    // Not a member (404) or an error: the page shows the neutral denial or the error state without business chrome.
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
  const b = br.data;
  const unread = moduleOn(b, "messaging") && can(b, "messages.use") ? await api.businessThreads(session, b.id).then((t) => t.reduce((n, x) => n + x.unread, 0)).catch(() => 0) : 0;
  const nav = businessNav(b, unread);
  const workspaces = wr.ok ? wr.data : [{ kind: "business" as const, id: b.id, name: b.name, href: `/business/${b.slug}`, roleLabel: roleLabel[b.viewer.role], detail: planLabel[b.subscription.plan] }];
  // Five on the phone bar, the most used first: Overview, Schedule, Tasks, Messages, then the next section in order.
  // Every section is also in the scrollable strip under the header.
  const preferred = ["", "/schedule", "/tasks", "/messages"].map((p) => `/business/${b.slug}${p}`);
  const first = nav.filter((n) => preferred.includes(n.href));
  const mobileNav = nav.length <= 5 ? nav : [...first, ...nav.filter((n) => !first.includes(n))].slice(0, 5);
  return (
    <BusinessShell
      business={{ id: b.id, slug: b.slug, name: b.name, planLabel: planLabel[b.subscription.plan], roleLabel: roleLabel[b.viewer.role] }}
      workspaces={workspaces}
      locations={b.locations.map((l) => ({ id: l.id, name: l.name, paused: l.paused }))}
      location={await selectedLocation(b)}
      nav={nav}
      mobileNav={mobileNav}
      user={{ name: me.name, email: me.email }}
      demoAccounts={mock?.demoAccounts() ?? null}
      banner={<BusinessBanner business={b} />}
    >
      {children}
    </BusinessShell>
  );
}
