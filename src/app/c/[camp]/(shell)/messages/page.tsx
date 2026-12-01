import type { Metadata } from "next";
import { PendingScreen } from "@/components/layout/PendingScreen";
import { SectionGate } from "@/components/layout/SectionGate";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("messages").title };

export default function MessagesPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="messages">
      {(ctx) => <PendingScreen section="messages" base={`/c/${ctx.camp.slug}`} />}
    </SectionGate>
  );
}
