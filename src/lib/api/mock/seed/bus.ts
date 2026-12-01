// Seed: bus term, routes, buses, shifts and the daily manifest for Alder Grove.
// Birch Hollow has no bus program (tests 1 and 21 rely on that difference).

export const busTerm = {
  id: "term_spring",
  campId: "camp_alder",
  name: "Spring term",
  startsOn: "2026-01-05",
  endsOn: "2026-06-26",
  cutoffMinutesBefore: 55,
  afterCutoff: "block" as const,
};

export const busRoutes = [
  { id: "route_north", campId: "camp_alder", name: "North loop", stops: ["Gate 1", "Block A", "Block C"] },
  { id: "route_south", campId: "camp_alder", name: "South loop", stops: ["Gate 2", "Block D", "Block F"] },
];

export const buses = [
  { id: "bus_2", campId: "camp_alder", name: "Bus 2", routeId: "route_north", capacity: 32, school: "Greenfield International School" },
  { id: "bus_5", campId: "camp_alder", name: "Bus 5", routeId: "route_south", capacity: 28, school: "Greenfield International School" },
];

/** Daily rides: camp-local times. Riders are child ids. */
export const rides = [
  {
    id: "ride_bus2_am",
    busId: "bus_2",
    direction: "am" as const,
    depart: "07:25",
    arrive: "08:05",
    riderIds: ["ch_layla", "ch_omar", "ch_tobi", "ch_zofia"],
  },
  {
    id: "ride_bus2_pm",
    busId: "bus_2",
    direction: "pm" as const,
    depart: "14:30",
    arrive: "15:10",
    riderIds: ["ch_layla", "ch_tobi", "ch_zofia"],
  },
  { id: "ride_bus5_am", busId: "bus_5", direction: "am" as const, depart: "07:20", arrive: "08:00", riderIds: ["ch_ines"] },
  { id: "ride_bus5_pm", busId: "bus_5", direction: "pm" as const, depart: "14:30", arrive: "15:05", riderIds: ["ch_ines"] },
];

export const shifts = [
  {
    id: "shift_bus2_am_today",
    busId: "bus_2",
    direction: "am" as const,
    dayOffset: 0,
    start: "07:15",
    end: "08:10",
    staffing: 2,
    volunteerIds: ["u_grace", "u_karim"],
  },
  {
    id: "shift_bus2_pm_today",
    busId: "bus_2",
    direction: "pm" as const,
    dayOffset: 0,
    start: "14:20",
    end: "15:15",
    staffing: 2,
    volunteerIds: ["u_karim"],
  },
  {
    id: "shift_bus5_pm_tomorrow",
    busId: "bus_5",
    direction: "pm" as const,
    dayOffset: 1,
    start: "14:20",
    end: "15:10",
    staffing: 2,
    volunteerIds: ["u_lucas"],
  },
];

/** Live status progression simulated by time of day (see mock/realtime.ts). */
export const liveStatusPlan = [
  { direction: "am" as const, atOffsetMin: -10, status: "departed" as const },
  { direction: "am" as const, atOffsetMin: 30, status: "five_minutes_away" as const },
  { direction: "am" as const, atOffsetMin: 40, status: "arrived" as const },
  { direction: "pm" as const, atOffsetMin: 0, status: "heading_home" as const },
  { direction: "pm" as const, atOffsetMin: 35, status: "five_minutes_away" as const },
  { direction: "pm" as const, atOffsetMin: 40, status: "arrived" as const },
];
