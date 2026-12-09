// Seed for coordinator delegations (ADM-13…15, COO-01/02). Day offsets are relative to when the store is built.
// Seeded people keep their coordinator area from people.ts until an admin changes their delegations; after that
// the delegation keys decide their access (src/lib/api/mock/overrides.ts).

import type { DelegationAreaKey, FunctionKey } from "@/lib/permissions/delegation-keys";

export type SeedDelegation = {
  id: string;
  campId: string;
  personId: string;
  area: DelegationAreaKey;
  customName?: string;
  committeeId?: string;
  mode: "full" | "custom";
  keys: FunctionKey[];
  /** Minor units in the camp currency. */
  limitMinor?: number;
  /** Spent under the delegation when the limit isn't tracked by the finance seed. */
  usedMinor?: number;
  /** Finance seed delegation whose live "used" figure this one reads (FIN-04 requests). */
  financeLinked?: boolean;
  startDay: number;
  expiresDay?: number;
  status: "scheduled" | "active" | "expired" | "revoked";
  appointedBy: string;
  parentId?: string;
  endReason?: string;
  endedDay?: number;
  /** Server counts for COO-02 tiles, by function key. */
  counts?: Partial<Record<FunctionKey, number>>;
  note?: string;
};

const social: FunctionKey[] = ["members.manage", "event.create", "event.publish", "calendar.manage", "requests.approve", "notices.send", "documents.manage", "assistants.assign", "reports.view", "finance.request"];
const bus: FunctionKey[] = ["requests.approve", "notices.send", "shifts.configure", "assistants.assign", "reports.view", "finance.request"];

export const yasminSocialKeys = social;
export const yasminBusKeys: FunctionKey[] = ["requests.approve", "notices.send", "shifts.configure", "reports.view", "finance.request"];

export const delegationSeed: SeedDelegation[] = [
  {
    id: "dlg_samir_social",
    campId: "camp_alder",
    personId: "u_samir",
    area: "social",
    committeeId: "cmt_social",
    mode: "full",
    keys: social,
    limitMinor: 200_000,
    financeLinked: true,
    startDay: -90,
    expiresDay: 200,
    status: "active",
    appointedBy: "Aiko Tanaka",
    counts: { "members.manage": 2, "event.create": 1, "event.publish": 2, "requests.approve": 3, "reports.view": 1 },
  },
  {
    id: "dlg_samir_ast_olu",
    campId: "camp_alder",
    personId: "u_olu",
    area: "social",
    committeeId: "cmt_social",
    mode: "custom",
    keys: ["event.create"],
    startDay: -30,
    status: "active",
    appointedBy: "Samir Tanaka",
    parentId: "dlg_samir_social",
  },
  {
    id: "dlg_samir_ast_priya",
    campId: "camp_alder",
    personId: "u_priya",
    area: "social",
    committeeId: "cmt_social",
    mode: "custom",
    keys: ["notices.send", "calendar.manage"],
    startDay: -20,
    expiresDay: 60,
    status: "active",
    appointedBy: "Samir Tanaka",
    parentId: "dlg_samir_social",
  },
  {
    id: "dlg_kwame_children",
    campId: "camp_alder",
    personId: "u_kwame",
    area: "children",
    committeeId: "cmt_children",
    mode: "custom",
    keys: ["members.manage", "event.create", "notices.send", "documents.manage"],
    startDay: -120,
    expiresDay: 5,
    status: "active",
    appointedBy: "Aiko Tanaka",
    counts: { "members.manage": 1, "event.create": 2 },
  },
  {
    id: "dlg_lucas_bus",
    campId: "camp_alder",
    personId: "u_lucas",
    area: "bus",
    mode: "full",
    keys: bus,
    limitMinor: 300_000,
    usedMinor: 85_000,
    startDay: -150,
    status: "active",
    appointedBy: "Aiko Tanaka",
    counts: { "requests.approve": 4, "notices.send": 0, "shifts.configure": 3, "reports.view": 1 },
  },
  {
    id: "dlg_sana_bus",
    campId: "camp_alder",
    personId: "u_sana",
    area: "bus",
    mode: "custom",
    keys: ["requests.approve", "notices.send"],
    startDay: -60,
    status: "active",
    appointedBy: "Lucas Fernandes",
    parentId: "dlg_lucas_bus",
  },
  // COO-01 scenario coordinator: full-control Social and custom Bus Duty (limit 50,000 with 42,000 used),
  // a scheduled Welcome Wagon delegation and a revoked Children's one. The Bus Duty delegation is revoked by a
  // timer 30 seconds after COO-01 first loads (test 34); Social loses `notices.send` 20 seconds after COO-02 opens.
  {
    id: "dlg_yasmin_social",
    campId: "camp_alder",
    personId: "u_yasmin",
    area: "social",
    committeeId: "cmt_social",
    mode: "full",
    keys: social,
    startDay: -45,
    expiresDay: 140,
    status: "active",
    appointedBy: "Aiko Tanaka",
    counts: { "members.manage": 6, "event.publish": 2, "requests.approve": 1, "calendar.manage": 0, "documents.manage": 0, "reports.view": 1 },
  },
  {
    id: "dlg_yasmin_bus",
    campId: "camp_alder",
    personId: "u_yasmin",
    area: "bus",
    mode: "custom",
    keys: ["requests.approve", "notices.send", "shifts.configure", "reports.view", "finance.request"],
    limitMinor: 50_000,
    usedMinor: 42_000,
    startDay: -30,
    expiresDay: 90,
    status: "active",
    appointedBy: "Aiko Tanaka",
    counts: { "requests.approve": 4, "shifts.configure": 3, "notices.send": 1, "reports.view": 1 },
  },
  {
    id: "dlg_yasmin_welcome",
    campId: "camp_alder",
    personId: "u_yasmin",
    area: "welcome",
    committeeId: "cmt_welcome",
    mode: "full",
    keys: ["members.manage", "event.create", "notices.send", "documents.manage", "reports.view"],
    startDay: 7,
    expiresDay: 190,
    status: "scheduled",
    appointedBy: "Aiko Tanaka",
  },
  {
    id: "dlg_yasmin_children",
    campId: "camp_alder",
    personId: "u_yasmin",
    area: "children",
    committeeId: "cmt_children",
    mode: "custom",
    keys: ["event.create", "notices.send"],
    startDay: -200,
    status: "revoked",
    appointedBy: "Aiko Tanaka",
    endReason: "Handed over to Kwame Mensah for the new term.",
    endedDay: -60,
  },
  {
    id: "dlg_reem_children",
    campId: "camp_alder",
    personId: "u_reem",
    area: "children",
    committeeId: "cmt_children",
    mode: "custom",
    keys: ["event.create", "documents.manage"],
    startDay: -300,
    status: "revoked",
    appointedBy: "Aiko Tanaka",
    endReason: "Moved out of the camp at the end of term.",
    endedDay: -1,
  },
  {
    id: "dlg_karim_bus",
    campId: "camp_alder",
    personId: "u_karim",
    area: "bus",
    mode: "custom",
    keys: ["notices.send", "shifts.configure"],
    startDay: 10,
    expiresDay: 120,
    status: "scheduled",
    appointedBy: "Aiko Tanaka",
  },
  {
    id: "dlg_priya_events",
    campId: "camp_alder",
    personId: "u_priya",
    area: "community_events",
    mode: "custom",
    keys: ["event.create", "calendar.manage"],
    startDay: -200,
    expiresDay: -20,
    status: "expired",
    appointedBy: "Aiko Tanaka",
    endedDay: -20,
  },
  {
    id: "dlg_lina_social",
    campId: "camp_elm",
    personId: "u_elm_lina",
    area: "social",
    committeeId: "cmt_elm_social",
    mode: "full",
    keys: social,
    limitMinor: 200_000,
    usedMinor: 64_000,
    startDay: -40,
    expiresDay: 120,
    status: "active",
    appointedBy: "Chidi Okafor",
    counts: { "members.manage": 1, "requests.approve": 2 },
  },
];

/** A Starter camp's coordinator (COO-02 Bus Duty tile shows the inline PlanGate). */
export const starterDelegation: SeedDelegation = {
  id: "dlg_dune_bus",
  campId: "camp_dune",
  personId: "u_basil",
  area: "bus",
  mode: "custom",
  keys: ["requests.approve", "notices.send"],
  startDay: -10,
  status: "active",
  appointedBy: "Rania Haddad",
};

/** Activity under a delegation (COO-02 "Recent activity" and part of ADM-15 history). */
export const delegationActivitySeed: { delegationId: string; minutesAgo: number; actor: string; action: string; target?: string }[] = [
  { delegationId: "dlg_samir_social", minutesAgo: 60 * 3, actor: "Samir Tanaka", action: "Published event", target: "Quiz night" },
  { delegationId: "dlg_samir_social", minutesAgo: 60 * 28, actor: "Samir Tanaka", action: "Approved join request", target: "Social committee" },
  { delegationId: "dlg_samir_social", minutesAgo: 60 * 24 * 4, actor: "Samir Tanaka", action: "Raised spending request", target: "Spring fair supplies" },
  { delegationId: "dlg_yasmin_social", minutesAgo: 60 * 6, actor: "Yasmin Saleh", action: "Sent notice", target: "Family picnic reminder" },
  { delegationId: "dlg_yasmin_bus", minutesAgo: 60 * 20, actor: "Yasmin Saleh", action: "Approved swap", target: "Bus 2 morning duty" },
  { delegationId: "dlg_yasmin_bus", minutesAgo: 60 * 24 * 2, actor: "Yasmin Saleh", action: "Raised spending request", target: "Bus first-aid kits" },
  { delegationId: "dlg_lucas_bus", minutesAgo: 60 * 2, actor: "Lucas Fernandes", action: "Published roster", target: "Week 14" },
  { delegationId: "dlg_kwame_children", minutesAgo: 60 * 24, actor: "Kwame Mensah", action: "Created event", target: "Craft afternoon" },
];
