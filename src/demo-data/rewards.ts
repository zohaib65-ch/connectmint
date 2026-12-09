// Seed: Rewards (RWD-01). Day offsets are relative to today in the camp's time zone.
//
// Scenarios: Noor (House 214) has earn entries from bus shifts and events, a manual adjustment, a reversed earn entry
// and its reversal, and one redemption in each status (pending, approved, fulfilled, declined, cancelled). A
// duplicate completion of the same bus shift is in the completions list and is dropped by the ledger builder, so
// it never adds points twice. Grace has a short history; every other resident starts with no entries.

export type RewardSourceType = "bus_shift" | "event_volunteer" | "committee_volunteer" | "achievement" | "redemption" | "manual";

export const rewardRuleSeeds: Record<string, { type: Exclude<RewardSourceType, "redemption" | "manual">; label: string; enabled: boolean; points: number }[]> = {
  camp_alder: [
    { type: "bus_shift", label: "Completed bus duty shift", enabled: true, points: 50 },
    { type: "event_volunteer", label: "Volunteered at a camp event", enabled: true, points: 30 },
    { type: "committee_volunteer", label: "Committee volunteer task", enabled: true, points: 20 },
    { type: "achievement", label: "Achievement bonus", enabled: false, points: 0 },
  ],
  camp_birch: [{ type: "bus_shift", label: "Completed bus duty shift", enabled: true, points: 40 }],
};

export type CatalogueSeed = {
  id: string;
  campId: string;
  name: string;
  description: string;
  imageUrl?: string;
  pointsCost: number;
  stock: number | null;
  perPersonLimit: number | null;
  requiresApproval: boolean;
  active: boolean;
  /** The mock sets stock to zero just before the first redemption is confirmed (409 out_of_stock). */
  raceOutOfStock?: boolean;
  /** The first redemption sees the cost change to this value (409 price_changed). */
  priceChangeTo?: number;
};

export const catalogueSeeds: CatalogueSeed[] = [
  { id: "rw_coffee", campId: "camp_alder", name: "Clubhouse coffee voucher", description: "Any hot drink at the clubhouse café.", pointsCost: 150, stock: null, perPersonLimit: null, requiresApproval: false, active: true },
  { id: "rw_bbq", campId: "camp_alder", name: "BBQ kit for an evening", description: "Gas grill, tools and a table, delivered to your house.", pointsCost: 250, stock: 4, perPersonLimit: 2, requiresApproval: false, active: true, priceChangeTo: 300 },
  { id: "rw_tshirt", campId: "camp_alder", name: "Camp T-shirt", description: "Cotton T-shirt with the Stephanie logo. Pick the size at the office.", pointsCost: 400, stock: 2, perPersonLimit: null, requiresApproval: true, active: true, raceOutOfStock: true },
  { id: "rw_tote", campId: "camp_alder", name: "Canvas tote bag", description: "Sturdy bag for the weekly market.", pointsCost: 200, stock: 0, perPersonLimit: null, requiresApproval: false, active: true },
  { id: "rw_parking", campId: "camp_alder", name: "Reserved parking for a week", description: "A shaded bay next to the clubhouse for seven days.", pointsCost: 500, stock: null, perPersonLimit: 1, requiresApproval: true, active: true },
  { id: "rw_pool", campId: "camp_alder", name: "Private pool hour", description: "One hour of the family pool for your household.", pointsCost: 800, stock: null, perPersonLimit: null, requiresApproval: true, active: true },
  { id: "rw_dinner", campId: "camp_alder", name: "Dinner for two at the clubhouse", description: "Three-course dinner on a Thursday evening.", pointsCost: 2000, stock: 3, perPersonLimit: 1, requiresApproval: true, active: true },
  { id: "rw_old_mug", campId: "camp_alder", name: "Camp mug", description: "No longer offered.", pointsCost: 100, stock: null, perPersonLimit: null, requiresApproval: false, active: false },
];

/** Verified completions that earn points. The ledger builder keeps one entry per (type, id). */
export const completionSeeds: { personId: string; type: "bus_shift" | "event_volunteer" | "committee_volunteer"; id: string; label: string; href?: string; d: number; reversed?: { d: number; reason: string } }[] = [
  { personId: "u_noor", type: "bus_shift", id: "sh_n1", label: "Bus duty, Bus 1 morning", href: "/bus", d: -96 },
  { personId: "u_noor", type: "bus_shift", id: "sh_n2", label: "Bus duty, Bus 1 afternoon", href: "/bus", d: -82 },
  { personId: "u_noor", type: "bus_shift", id: "sh_n3", label: "Bus duty, Bus 2 morning", href: "/bus", d: -70 },
  { personId: "u_noor", type: "event_volunteer", id: "ev_spring_fair", label: "Spring fair volunteer", href: "/events", d: -64 },
  { personId: "u_noor", type: "bus_shift", id: "sh_n4", label: "Bus duty, Bus 1 morning", href: "/bus", d: -55 },
  // The same shift reported twice (a retried completion): dropped, never earns twice.
  { personId: "u_noor", type: "bus_shift", id: "sh_n4", label: "Bus duty, Bus 1 morning", href: "/bus", d: -55 },
  { personId: "u_noor", type: "committee_volunteer", id: "ct_welcome_packs", label: "Packed welcome bags (Welcome committee)", d: -48 },
  { personId: "u_noor", type: "event_volunteer", id: "ev_movie_night", label: "Movie night volunteer", href: "/events", d: -40, reversed: { d: -38, reason: "The movie night was cancelled, so the volunteer shift didn't happen." } },
  { personId: "u_noor", type: "bus_shift", id: "sh_n5", label: "Bus duty, Bus 2 afternoon", href: "/bus", d: -30 },
  { personId: "u_noor", type: "bus_shift", id: "sh_n6", label: "Bus duty, Bus 1 morning", href: "/bus", d: -21 },
  { personId: "u_noor", type: "bus_shift", id: "sh_n7", label: "Bus duty, Bus 1 afternoon", href: "/bus", d: -9 },
  { personId: "u_noor", type: "event_volunteer", id: "ev_quiz_setup", label: "Quiz night set-up", href: "/events", d: -4 },
  { personId: "u_grace", type: "bus_shift", id: "sh_g1", label: "Bus duty, Bus 2 morning", href: "/bus", d: -14 },
  { personId: "u_grace", type: "bus_shift", id: "sh_g2", label: "Bus duty, Bus 2 morning", href: "/bus", d: -7 },
];

export const adjustmentSeeds: { personId: string; points: number; reason: string; actorId: string; actorName: string; d: number }[] = [
  { personId: "u_noor", points: 1840, reason: "Founding resident bonus for setting up the bus rota", actorId: "u_aiko", actorName: "Aiko Tanaka", d: -100 },
];

export const redemptionSeeds: {
  id: string;
  personId: string;
  itemId: string;
  pointsCost: number;
  status: "pending" | "approved" | "fulfilled" | "declined" | "cancelled";
  d: number;
  decidedD?: number;
  decidedBy?: string;
  reason?: string;
  note?: string;
}[] = [
  { id: "rd_parking", personId: "u_noor", itemId: "rw_parking", pointsCost: 500, status: "fulfilled", d: -60, decidedD: -59, decidedBy: "Aiko Tanaka", note: "Bay 4 is yours from Sunday." },
  { id: "rd_pool", personId: "u_noor", itemId: "rw_pool", pointsCost: 800, status: "declined", d: -35, decidedD: -34, decidedBy: "Aiko Tanaka", reason: "The pool is closed for tiling that week. Please choose another week." },
  { id: "rd_coffee_c", personId: "u_noor", itemId: "rw_coffee", pointsCost: 150, status: "cancelled", d: -26 },
  { id: "rd_tshirt", personId: "u_noor", itemId: "rw_tshirt", pointsCost: 400, status: "approved", d: -6, decidedD: -5, decidedBy: "Aiko Tanaka", note: "Collect it from the office on Thursday." },
  { id: "rd_coffee", personId: "u_noor", itemId: "rw_coffee", pointsCost: 150, status: "pending", d: -1 },
];

export const achievementSeeds: { id: string; campId: string; name: string; description: string; icon: "bus" | "heart-handshake" | "star" | "users" | "award"; target: number; count: (personId: string) => number; earnedD?: Record<string, number> }[] = [
  { id: "ach_founder", campId: "camp_alder", name: "Founding resident", description: "Helped set up camp services in the first term.", icon: "star", target: 1, count: (p) => (p === "u_noor" ? 1 : 0), earnedD: { u_noor: -100 } },
  { id: "ach_first_shift", campId: "camp_alder", name: "First shift", description: "Completed your first bus duty shift.", icon: "bus", target: 1, count: (p) => (p === "u_noor" || p === "u_grace" ? 1 : 0), earnedD: { u_noor: -96, u_grace: -14 } },
  { id: "ach_bus_regular", campId: "camp_alder", name: "Bus regular", description: "Complete 10 bus duty shifts.", icon: "bus", target: 10, count: (p) => ({ u_noor: 7, u_grace: 2 })[p] ?? 0 },
  { id: "ach_event_helper", campId: "camp_alder", name: "Event helper", description: "Volunteer at 5 camp events.", icon: "heart-handshake", target: 5, count: (p) => ({ u_noor: 2 })[p] ?? 0 },
];
