import type { Metadata } from "next";
import { Suspense } from "react";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { CommunityList } from "@/features/auth/components/CommunityList";
import { CommunitiesSkeleton } from "@/features/auth/components/CommunitiesSkeleton";

export const metadata: Metadata = { title: "Your communities" };

/** AUTH-08: lists only the signed-in user's own memberships. */
export default function CommunitiesPage() {
  return (
    <div className="min-h-svh bg-background">
      <OfflineBanner />
      <main id="main" className="w-full max-w-[672px] space-y-6 px-4 py-8 md:px-8 lg:py-10">
        <Suspense fallback={<CommunitiesSkeleton />}>
          <CommunityList />
        </Suspense>
      </main>
    </div>
  );
}
