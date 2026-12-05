// Timer-driven real-time simulation. Bus status follows the day's timetable: each time the event log is read,
// any status step whose time has passed is emitted once, as the live feed would.

import "server-only";
import { localDateInZone } from "@/lib/format/date";
import { rideStatus } from "./derive";
import type { SeedCamp } from "@/demo-data/people";
import { emit, store } from "./store";

export function tickLiveStatus(camp: SeedCamp, now = new Date()): void {
  const s = store();
  const day = localDateInZone(now, camp.timeZone);
  for (const ride of s.rides) {
    const bus = s.buses.find((b) => b.id === ride.busId && b.campId === camp.id);
    if (!bus) continue;
    const status = rideStatus(camp, ride.depart, ride.direction, now);
    if (!status) continue;
    const key = `${day}:${ride.id}:${status}`;
    if (s.emittedStatus.has(key)) continue;
    s.emittedStatus.add(key);
    emit(camp.id, {
      topic: `bus:${bus.id}:status`,
      type: "bus.status",
      occurredAt: now.toISOString(),
      actor: "Bus volunteer",
      data: { rideId: ride.id, busId: bus.id, direction: ride.direction, status },
    });
  }
}
