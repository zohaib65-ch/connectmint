import type { Metadata } from "next";
import { PendingScreen } from "@/components/layout/PendingScreen";
import { SectionGate } from "@/components/layout/SectionGate";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("wall").title };

export default function WallPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="wall">
      {(ctx) => <PendingScreen section="wall" base={`/c/${ctx.camp.slug}`} />}
    </SectionGate>
  );
}
