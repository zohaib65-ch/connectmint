import type { Metadata } from "next";
import { Suspense } from "react";
import { HouseholdHub } from "@/features/households/components/HouseholdHub";
import { SectionLoading } from "@/components/layout/SectionStates";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";

export const metadata: Metadata = { title: "Your households" };

/** M3: every household the person belongs to, standalone or HomeConnect Lite inside a camp. */
export default function HouseholdsPage() {
  return (
    <div className="min-h-svh bg-background">
      <OfflineBanner />
      <Suspense fallback={<main id="main" className="mx-auto w-full max-w-5xl px-4 py-8 md:px-8"><SectionLoading /></main>}>
        <HouseholdHub />
      </Suspense>
    </div>
  );
}
