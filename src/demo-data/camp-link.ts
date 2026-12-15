// M3 Batch 4 authorized CampConnect integration seed (docs/api-contract.md § CampConnect integration). Read only by
// src/lib/api (ESLint blocks it elsewhere).
//
// Ama Osei is a Birch Hollow resident (House 27) and owner of the standalone Osei household. Her household is
// connected to her camp account and shares staff working times only: no names, no leave, and never conversations,
// payroll, documents or grocery records (those can't be shared at all).

export type SeedCampLink = { householdId: string; campId: string; personId: string; connectedD: number; shares: ("staff_schedule_times" | "staff_names" | "staff_leave")[] };

export const seedCampLinks: SeedCampLink[] = [{ householdId: "hhs_osei", campId: "camp_birch", personId: "u_ama", connectedD: -20, shares: ["staff_schedule_times"] }];
