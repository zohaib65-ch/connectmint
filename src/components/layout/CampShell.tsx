import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { firstIncompleteStep } from "@/features/onboarding/components/OnboardingWizard";
import { api, apiMode, mock } from "@/lib/api";
import { getSession } from "@/lib/auth/session";
import { buildNav } from "@/lib/permissions/sections";
import { RealtimeProvider } from "@/lib/realtime/RealtimeProvider";
import { resolveCamp } from "@/lib/tenant/resolve";
import { AccountMenu } from "./AccountMenu";
import { AppShell } from "./AppShell";
import { SuspensionBanner } from "@/components/shared/states/SuspensionBanner";

const initials = (name: string) =>
  name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

export async function CampShell({ params, children }: { params: Promise<{ camp: string }>; children: ReactNode }) {
  const { camp: slug } = await params;
  const resolution = await resolveCamp(slug);
  if (!resolution.ok) {
    // No shell for a camp the user can't open; the page renders the neutral denial itself (TenantDenied).
    return (
      <main id="main" className="w-full px-4">
        {children}
      </main>
    );
  }
  const { camp, access, me, memberships } = resolution.ctx;
  const base = `/c/${camp.slug}`;
  const session = await getSession();
  const isResident = access.roles.some((r) => r.role === "resident");
  const [notifications, onboarding, workspaces] = await Promise.all([
    api.notifyInbox(session, { suite: "campconnect", tenantId: camp.campId }, "unread").catch(() => ({ unreadCount: 0 })),
    // First sign-in (ONB rule 19): residents go through the welcome steps until the required ones are done.
    isResident ? api.onboardingState(session, camp.campId).catch(() => null) : Promise.resolve(null),
    api.myWorkspaces(session).catch(() => null),
  ]);
  const nextStep = onboarding ? firstIncompleteStep(onboarding) : null;
  if (nextStep) redirect(`${base}/welcome/${nextStep}`);
  const nav = buildNav(base, access, camp.features);

  return (
    <RealtimeProvider campId={camp.campId} mode={apiMode}>
      <AppShell
        camp={{ slug: camp.slug, name: camp.name, initials: camp.initials, logoUrl: camp.logoUrl, brandColor: camp.brandColor }}
        workspaces={{
          campId: camp.campId,
          list:
            workspaces ??
            memberships
              .filter((m) => m.membershipStatus === "active")
              .map((m) => ({ kind: "camp" as const, id: m.campId, name: m.name, href: `/c/${m.slug}/home`, roleLabel: m.roleLabel, detail: "Community" })),
        }}
        nav={nav}
        banner={
          camp.status !== "active" ? (
            <SuspensionBanner
              status={camp.status}
              graceEndsAt={camp.graceEndsAt}
              timeZone={camp.timeZone}
              isAdmin={access.permissions.some((g) => g.key === "billing.manage")}
              billingHref={`${base}/admin/billing`}
              exportHref={access.permissions.some((g) => g.key === "admin.access") ? `${base}/admin/exports` : `${base}/account/privacy`}
            />
          ) : null
        }
        topBar={{
          base,
          user: { name: me.name, initials: initials(me.name) },
          unreadNotifications: notifications.unreadCount,
          demoMode: apiMode === "mock",
          accountSwitcher: (
            <AccountMenu
              name={me.name}
              email={me.email}
              initials={initials(me.name)}
              accountHref={`${base}/account`}
              demoAccounts={mock?.demoAccounts() ?? null}
              currentEmail={me.email}
            />
          ),
        }}
      >
        {children}
      </AppShell>
    </RealtimeProvider>
  );
}
