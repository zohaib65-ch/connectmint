import type { Metadata } from "next";
import { PendingScreen } from "@/components/layout/PendingScreen";
import { SectionGate } from "@/components/layout/SectionGate";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("crew").title };

export default function CrewPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="crew">
      {(ctx) => <PendingScreen section="crew" base={`/c/${ctx.camp.slug}`} />}
    </SectionGate>
  );
}
