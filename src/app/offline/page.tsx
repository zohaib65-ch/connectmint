import type { Metadata } from "next";
import { WifiOffIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/states/EmptyState";

export const metadata: Metadata = { title: "You're offline" };

/** SYS-01: shown by the service worker when a page isn't cached and there's no connection. */
export default function OfflinePage() {
  return (
    <main id="main" className="mx-auto w-full max-w-xl px-4 py-16">
      <EmptyState
        icon={WifiOffIcon}
        title="You're offline"
        description="This page wasn't saved for offline use. Home, Calendar, the Camp Guide, the directory, bus rides, recent messages, checklists and the map open offline once you've visited them. Reconnect to load this page."
      />
    </main>
  );
}
