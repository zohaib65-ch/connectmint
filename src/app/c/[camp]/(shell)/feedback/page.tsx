import type { Metadata } from "next";
import { PendingScreen } from "@/components/layout/PendingScreen";
import { SectionGate } from "@/components/layout/SectionGate";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("feedback").title };

export default function FeedbackPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="feedback">
      {(ctx) => <PendingScreen section="feedback" base={`/c/${ctx.camp.slug}`} />}
    </SectionGate>
  );
}
