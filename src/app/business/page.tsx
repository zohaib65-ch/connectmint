import type { Metadata } from "next";
import { Suspense } from "react";
import { SectionLoading } from "@/components/layout/SectionStates";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { BusinessHub } from "@/features/businesses/components/BusinessHub";

export const metadata: Metadata = { title: "Your businesses" };

/** M4: every business the person belongs to, plus their camps and households (one identity, separate data). */
export default function BusinessesPage() {
  return (
    <div className="min-h-svh bg-background">
      <OfflineBanner />
      <Suspense fallback={<main id="main" className="mx-auto w-full max-w-5xl px-4 py-8 md:px-8"><SectionLoading /></main>}>
        <BusinessHub />
      </Suspense>
    </div>
  );
}
