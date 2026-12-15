// M3: a standalone household (no camp) uses the HomeConnect Lite store and rules for its staff, tasks, checklists,
// groceries, meals, attendance and leave. The Lite adapter is addressed by a camp id; a standalone household is
// addressed by the scope "hh:<householdId>" instead. The households domain registers how to resolve that scope here at
// load, so neither domain imports the other's adapter (no import cycle). Server-only, mock only.

import "server-only";
import type { Session } from "../contract";

export const STANDALONE_PREFIX = "hh:";
export { standaloneScope } from "../scope";
export const isStandaloneScope = (scope: string) => scope.startsWith(STANDALONE_PREFIX);

export type StandaloneWho = {
  personId: string;
  name: string;
  householdId: string;
  manager: boolean;
  permissions: string[];
  features: string[];
  tz: string;
  today: string;
  currency: string;
};

export type StandaloneResolver = {
  who(session: Session, householdId: string): StandaloneWho;
  /** Active family members who can be assigned work, or undefined when the household isn't standalone. */
  adults(householdId: string): string[] | undefined;
  /** Lite role shown for a family member (manager when they may manage staff). */
  liteRole(householdId: string, personId: string): "manager" | "contributor";
  /** The household's property ids (empty for a camp household). */
  properties(householdId: string): string[];
  tz(householdId: string): string | undefined;
  currency(householdId: string): string | undefined;
  /** The household's display name (staff screens say "Asante household" where a camp says "House 214"). */
  name(householdId: string): string | undefined;
  /**
   * Batch 4 Staff workspace: the signed-in account's staff record in this household. Throws 404 when the account
   * doesn't work there (same answer as a household that doesn't exist). `staffId` stands in for a person id: tasks,
   * checklists, leave and shopping lists refer to standalone staff by staff id.
   */
  staffAccount(session: Session, householdId: string): { staffId: string; name: string; tz: string; today: string };
};

const reg = globalThis as unknown as { __collabmintStandalone?: StandaloneResolver };
export function registerStandalone(r: StandaloneResolver) {
  reg.__collabmintStandalone = r;
}
export function standalone(): StandaloneResolver | undefined {
  return reg.__collabmintStandalone;
}
