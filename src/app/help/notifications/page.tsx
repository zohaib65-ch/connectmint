import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { InstallGuide } from "@/features/notify/components/NotifyScreens";

export const metadata: Metadata = { title: "Install the app and allow notifications" };

/** Public install and permission instructions for iOS, Android and desktop browsers (M4 Batch 6). */
export default function NotificationHelpPage() {
  return (
    <main id="main" className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <PageHeader title="Install CollabMint and allow notifications" description="The same steps work for CampConnect, HomeConnect and BusinessConnect." />
      <InstallGuide />
    </main>
  );
}
