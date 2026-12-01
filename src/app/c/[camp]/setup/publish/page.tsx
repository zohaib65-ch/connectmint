import type { Metadata } from "next";
import { headers } from "next/headers";
import { PublishChecklist } from "@/features/setup/components/PublishChecklist";
import { SetupWizard } from "@/features/setup/components/SetupWizard";

export const metadata: Metadata = { title: "Setup: publish" };

/** SET-05: review requirements and publish the portal (wizard step 6). */
export default function SetupPublishPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SetupWizard params={params} step="publish" deniedText="Only camp admins can publish this community.">
      {async ({ camp }, state) => {
        const h = await headers();
        const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
        const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
        return <PublishChecklist state={state} timeZone={camp.timeZone} origin={host ? `${proto}://${host}` : ""} />;
      }}
    </SetupWizard>
  );
}
