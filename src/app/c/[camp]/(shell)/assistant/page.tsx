import type { Metadata } from "next";
import { PendingScreen } from "@/components/layout/PendingScreen";
import { SectionGate } from "@/components/layout/SectionGate";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("assistant").title };

export default function AssistantPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="assistant">
      {(ctx) => <PendingScreen section="assistant" base={`/c/${ctx.camp.slug}`} />}
    </SectionGate>
  );
}
