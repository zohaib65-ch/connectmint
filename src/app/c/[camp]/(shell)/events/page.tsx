import type { Metadata } from "next";
import { PendingScreen } from "@/components/layout/PendingScreen";
import { SectionGate } from "@/components/layout/SectionGate";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("events").title };

export default function EventsPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="events">
      {(ctx) => <PendingScreen section="events" base={`/c/${ctx.camp.slug}`} />}
    </SectionGate>
  );
}
