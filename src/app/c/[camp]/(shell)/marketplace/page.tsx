import type { Metadata } from "next";
import { PendingScreen } from "@/components/layout/PendingScreen";
import { SectionGate } from "@/components/layout/SectionGate";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("marketplace").title };

export default function MarketplacePage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="marketplace">
      {(ctx) => <PendingScreen section="marketplace" base={`/c/${ctx.camp.slug}`} />}
    </SectionGate>
  );
}
