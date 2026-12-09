import type { Metadata } from "next";
import { load } from "@/features/admin/api";
import { PlatformFrame, requireSession } from "@/features/platform/shell";
import { PlansView } from "@/features/platform/components/PlatformViews";

export const metadata: Metadata = { title: "Plans" };

/** PLT-04: plans (read-only until the client confirms). */
export default async function PlansPage() {
  await requireSession("/platform/plans");
  const result = await load("platformPlans");
  return (
    <PlatformFrame active="plans" title="Plans" description="Prices, limits and tenants on each plan." result={result}>
      {(d) => <PlansView plans={d} />}
    </PlatformFrame>
  );
}
