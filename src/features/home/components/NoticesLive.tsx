"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useRealtime } from "@/lib/realtime/RealtimeProvider";

/** Refreshes the notices when an urgent notification arrives, and announces it (assertive). */
export function NoticesLive() {
  const router = useRouter();
  const [message, setMessage] = useState("");
  useRealtime(
    (topic) => topic.startsWith("user:"),
    (event) => {
      const data = event.data as { urgent?: boolean; title?: string };
      if (event.type !== "notification.created" || !data.urgent) return;
      setMessage(`Urgent notice: ${data.title ?? ""}`);
      router.refresh();
    },
  );
  return (
    <p aria-live="assertive" className="sr-only">
      {message}
    </p>
  );
}
