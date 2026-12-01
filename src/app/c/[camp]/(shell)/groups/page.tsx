import type { Metadata } from "next";
import { PendingScreen } from "@/components/layout/PendingScreen";
import { SectionGate } from "@/components/layout/SectionGate";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("groups").title };

export default function GroupsPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="groups">
      {(ctx) => <PendingScreen section="groups" base={`/c/${ctx.camp.slug}`} />}
    </SectionGate>
  );
}
