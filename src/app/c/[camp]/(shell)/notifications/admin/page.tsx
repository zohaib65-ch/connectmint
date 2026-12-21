import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { PageState } from "@/components/shared/states/PageState";
import { getNotifyAdmin } from "@/features/notify/api";
import { NotifyAdmin } from "@/features/notify/components/NotifyScreens";

export const metadata: Metadata = { title: "Notification templates" };

/** Camp admins: templates (with lock-screen text) and the delivery log, from the shared notification module. */
export default function CampNotifyAdminPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="notifications">
      {async ({ camp }) => {
        const side = { suite: "campconnect" as const, tenantId: camp.campId };
        const r = await getNotifyAdmin(side);
        return (
          <>
            <PageHeader title="Notification templates and log" description="What the camp sends, what a locked phone shows, and what was delivered." />
            <PageState result={r}>{(d) => <NotifyAdmin side={side} data={d} />}</PageState>
          </>
        );
      }}
    </SectionGate>
  );
}
