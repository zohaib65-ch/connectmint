"use client";

import { BRAND } from "@/lib/brand-colors";
import type { CSSProperties, ReactNode } from "react";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { ensureContrast } from "@/lib/format/color";
import { AppSidebar } from "./AppSidebar";
import { BottomNav } from "./BottomNav";
import { TopBar, type TopBarProps } from "./TopBar";
import type { Workspace } from "@/lib/api/domains/businesses/types";
import type { CampSummary, NavModel } from "./nav";

export type AppShellProps = {
  camp: CampSummary & { brandColor?: string };
  /** The shared workspace switcher: this camp's id and every workspace of the signed-in person. */
  workspaces: { campId: string; list: Workspace[] };
  nav: NavModel;
  topBar: Omit<TopBarProps, "camp" | "searchPages">;
  /** Grace or suspension notice shown above the page. */
  banner?: ReactNode;
  children: ReactNode;
};

/**
 * Sidebar from 1024px, BottomNav below. Branding is scoped to this subtree with inline CSS variables,
 * so one camp's colour can never leak into another (acceptance test 2).
 */
export function AppShell({ camp, workspaces, nav, topBar, banner, children }: AppShellProps) {
  // The brand is used for white text on fills and for text on white, lavender and the lavender-strong pill.
  // Checking against lavender-strong (the darkest of those) guarantees 4.5:1 for all of them.
  const brand = ensureContrast(camp.brandColor ?? BRAND.royal, BRAND.lavenderStrong).color;
  const searchPages = [...nav.primary, ...nav.tools.flatMap((g) => g.items)];
  return (
    <div style={{ "--brand": brand, "--brand-foreground": BRAND.white } as CSSProperties} className="contents">
      <SidebarProvider>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-card focus:px-3 focus:py-2"
        >
          Skip to content
        </a>
        <AppSidebar nav={nav} camp={camp} workspaces={workspaces} user={topBar.user} accountHref={`${topBar.base}/account`} />
        <SidebarInset id="main" tabIndex={-1} className="min-w-0 bg-background">
          <TopBar camp={camp} searchPages={searchPages} {...topBar} />
          <OfflineBanner />
          {banner}
          <div className="w-full flex-1 px-4 pb-24 pt-6 md:px-6 lg:px-8 lg:pb-10">{children}</div>
        </SidebarInset>
        <BottomNav items={nav.primary} />
      </SidebarProvider>
    </div>
  );
}
