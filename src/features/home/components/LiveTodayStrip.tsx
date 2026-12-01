"use client";

import { useState } from "react";
import { TodayStrip } from "@/components/shared/data/TodayStrip";
import type { StatusKey } from "@/components/shared/display/status";
import type { TodayItem } from "@/lib/api/types";
import { useRealtime } from "@/lib/realtime/RealtimeProvider";

type BusStatusEvent = { rideId: string; status: StatusKey };

/** The Today strip with bus rides updated from the live status feed (topic bus:{busId}:status). */
export function LiveTodayStrip({
  items: initial,
  timeZone,
  now,
  base,
}: {
  items: TodayItem[];
  timeZone: string;
  now: string;
  base: string;
}) {
  const [items, setItems] = useState(initial);
  const [announcement, setAnnouncement] = useState("");
  useRealtime(
    (topic) => topic.startsWith("bus:") && topic.endsWith(":status"),
    (event) => {
      const data = event.data as BusStatusEvent;
      setItems((current) => current.map((item) => (item.id === data.rideId ? { ...item, liveStatus: data.status } : item)));
      const ride = initial.find((i) => i.id === data.rideId);
      if (ride) setAnnouncement(`${ride.title}: ${data.status.replaceAll("_", " ")}`);
    },
  );
  return (
    <>
      <TodayStrip items={items} timeZone={timeZone} now={now} calendarHref={`${base}/calendar`} eventsHref={`${base}/events`} />
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </>
  );
}
