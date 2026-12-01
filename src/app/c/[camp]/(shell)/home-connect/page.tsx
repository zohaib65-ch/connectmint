import type { Metadata } from "next";
import { PendingScreen } from "@/components/layout/PendingScreen";
import { SectionGate } from "@/components/layout/SectionGate";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("home-connect").title };

export default function HomeConnectPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="home-connect">
      {(ctx) => <PendingScreen section="home-connect" base={`/c/${ctx.camp.slug}`} />}
    </SectionGate>
  );
}
