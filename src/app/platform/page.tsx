import type { Metadata } from "next";
import { load } from "@/features/admin/api";
import { PlatformFrame, requireSession } from "@/features/platform/shell";
import { OverviewView } from "@/features/platform/components/PlatformViews";

export const metadata: Metadata = { title: "Platform console" };

/** PLT-01: platform overview. Scope awaiting client confirmation. */
export default async function PlatformPage() {
  await requireSession("/platform");
  const result = await load("platformOverview");
  return (
    <PlatformFrame active="overview" title="Overview" description="Tenants, revenue and support at a glance." result={result}>
      {(d) => <OverviewView data={d} />}
    </PlatformFrame>
  );
}
