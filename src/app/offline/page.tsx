import type { Metadata } from "next";
import { OfflineScreen } from "@/components/layout/OfflineScreen";

export const metadata: Metadata = { title: "You're offline" };

/** SYS-01: shown by the service worker when a page isn't cached and there's no connection. */
export default function OfflinePage() {
  return <OfflineScreen />;
}
