import type { Metadata } from "next";
import { SectionGate } from "@/components/layout/SectionGate";
import { getRecipient } from "@/features/messaging/api";
import { NewMessageForm } from "@/features/messaging/components/NewMessageForm";

export const metadata: Metadata = { title: "New message" };

/** MSG-03: new direct or group conversation. `?to={personId}` prefills one recipient (opaque id only). */
export default function NewMessagePage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<{ to?: string }> }) {
  return (
    <SectionGate params={params} section="messages">
      {async ({ camp }) => {
        const { to } = await searchParams;
        const prefill = to ? await getRecipient(camp.campId, to) : null;
        return <NewMessageForm campId={camp.campId} base={`/c/${camp.slug}/messages`} prefill={prefill?.ok ? prefill.data : null} />;
      }}
    </SectionGate>
  );
}
