import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SectionGate } from "@/components/layout/SectionGate";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import {
  BannerSkeleton,
  CardsSkeleton,
  ComingUpSection,
  GridSkeleton,
  HeadcountSection,
  MapSection,
  MapSkeleton,
  NoticesSection,
  QuickLinksSection,
  RowsSkeleton,
  StatsSkeleton,
  StripSkeleton,
  TodaySection,
  HomeHeading,
  WelcomeSection,
  UrgentNoticeBanner,
} from "@/features/home/components/HomeSections";
import { PostSkeleton, WallPreview, wallCtx } from "@/features/wall";
import { can } from "@/lib/permissions/access";
import { isCampAdmin } from "@/lib/permissions/sections";
import type { CampContext } from "@/lib/tenant/resolve";

export const metadata: Metadata = { title: "Home" };

const homeRoles = new Set([
  "resident",
  "guardian",
  "committee_member",
  "committee_chair",
  "finance_officer",
  "camp_admin",
  "coordinator",
  "bus_volunteer",
]);

// HOME-01 section 9: the wall preview is for residents, admins and coordinators.
const wallRoles = new Set(["resident", "guardian", "camp_admin", "coordinator"]);

async function HomeWall({ campCtx }: { campCtx: CampContext }) {
  return <WallPreview ctx={await wallCtx(campCtx)} />;
}

/** HOME-01. Route kept at /c/[camp]/home (the camp index redirects here). */
export default function HomePage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="home">
      {(campCtx) => {
        const { camp, access } = campCtx;
        const base = `/c/${camp.slug}`;
        // Camp admins have their own dashboard; Home is for residents.
        if (isCampAdmin(access)) redirect(`${base}/admin`);
        // Rule 1: crew land on MNT-05 and household staff on STF-01, unless they hold a role that uses Home.
        if (!access.roles.some((r) => homeRoles.has(r.role))) {
          if (access.roles.some((r) => r.role === "maintenance_crew")) redirect(`${base}/crew`);
          if (access.roles.some((r) => r.role === "household_staff")) redirect(`${base}/staff`);
        }
        const ctx = { campId: camp.campId, base, timeZone: camp.timeZone, campName: camp.name };
        return (
          <>
            <HomeHeading />
            <OfflineBanner />
            <div className="space-y-6">
              <Suspense fallback={<BannerSkeleton />}>
                <UrgentNoticeBanner {...ctx} />
              </Suspense>
              <Suspense fallback={<StripSkeleton />}>
                <TodaySection {...ctx} />
              </Suspense>
              <Suspense fallback={null}>
                <WelcomeSection {...ctx} />
              </Suspense>
              <Suspense fallback={<GridSkeleton />}>
                <QuickLinksSection {...ctx} />
              </Suspense>
              <Suspense fallback={<StatsSkeleton />}>
                <HeadcountSection {...ctx} isAdmin={can(access, "admin.access")} />
              </Suspense>
              <Suspense fallback={<CardsSkeleton title="coming up" />}>
                <ComingUpSection {...ctx} />
              </Suspense>
              <div className="grid items-start gap-6 lg:grid-cols-12">
                <div className="space-y-6 lg:col-span-8">
                  <Suspense fallback={<RowsSkeleton title="notices" />}>
                    <NoticesSection {...ctx} />
                  </Suspense>
                  {access.roles.some((r) => wallRoles.has(r.role)) ? (
                    <Suspense fallback={<PostSkeleton />}>
                      <HomeWall campCtx={campCtx} />
                    </Suspense>
                  ) : null}
                </div>
                <div className="lg:sticky lg:top-20 lg:col-span-4">
                  <Suspense fallback={<MapSkeleton />}>
                    <MapSection {...ctx} />
                  </Suspense>
                </div>
              </div>
            </div>
          </>
        );
      }}
    </SectionGate>
  );
}
