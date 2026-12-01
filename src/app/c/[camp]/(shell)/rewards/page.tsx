import type { Metadata } from "next";
import { PendingScreen } from "@/components/layout/PendingScreen";
import { SectionGate } from "@/components/layout/SectionGate";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("rewards").title };

export default function RewardsPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="rewards">
      {(ctx) => <PendingScreen section="rewards" base={`/c/${ctx.camp.slug}`} />}
    </SectionGate>
  );
}
