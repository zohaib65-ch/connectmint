// Camp-level overrides the admin, delegation, billing and platform mocks write and the access derivation reads
// (batch 10). Kept apart from the core store so "Reset demo data" rebuilds them through the domain-store registry
// without this module importing core.ts (derive.ts imports it, and core.ts imports derive.ts).

import "server-only";
import type { CampStatus } from "../types";
import type { FeatureKey } from "@/lib/entitlements/plans";
import { grantKeysFor } from "@/lib/permissions/delegation-keys";
import { yasminBusKeys, yasminSocialKeys } from "@/demo-data/delegations";

type Overrides = {
  /** ADM-12: per camp and role, keys added to or removed from the built-in grants. */
  roleGrants: Map<string, { added: string[]; removed: string[] }>;
  /** ADM-13…15: a coordinator's delegated keys in a camp. Absent: the seed's coordinator area grants apply. */
  delegatedKeys: Map<string, string[]>;
  /** ADM-02 suspensions and ADM-04 deactivations: members who can't open the camp. */
  blocked: Set<string>;
  /** BIL-01 / PLT-03: subscription standing shown in the shell banner. */
  campStatus: Map<string, { status: CampStatus; graceEndsAt?: string }>;
  /** ADM-07: logo per camp. */
  logos: Map<string, string>;
  /** ADM-21 feature switches turned off, and PLT-03 entitlement overrides (true adds, false removes). */
  disabledFeatures: Map<string, Set<FeatureKey>>;
  entitlements: Map<string, Map<FeatureKey, { enabled: boolean; reason: string; expiresAt?: string }>>;
};

function build(): Overrides {
  return {
    roleGrants: new Map(),
    // Yasmin Saleh holds Social and Bus Duty delegations from the start (COO-01 scenario).
    delegatedKeys: new Map([
      ["camp_alder:u_yasmin", [...new Set([...grantKeysFor("social", yasminSocialKeys), ...grantKeysFor("bus", yasminBusKeys)])]],
    ]),
    blocked: new Set(),
    // BIL-01 scenario: Birch Hollow's payment failed and it is in its grace period (5 days left).
    campStatus: new Map([["camp_birch", { status: "grace", graceEndsAt: new Date(Date.now() + 5 * 86_400_000).toISOString() }]]),
    logos: new Map(),
    disabledFeatures: new Map(),
    // PLT-03 scenario: Elm Crossing has an `integrations` override (pilot) that expires next month.
    entitlements: new Map([
      [
        "camp_elm",
        new Map<FeatureKey, { enabled: boolean; reason: string; expiresAt?: string }>([
          [
            "integrations",
            {
              enabled: true,
              reason: "Pilot of the calendar sync integration.",
              expiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
            },
          ],
        ]),
      ],
    ]),
  };
}

const registry = globalThis as unknown as { __collabmintDomainStores?: Map<string, { value: unknown; build: () => unknown }> };

export function overrides(): Overrides {
  registry.__collabmintDomainStores ??= new Map();
  let entry = registry.__collabmintDomainStores.get("overrides");
  if (!entry || entry.build !== build) {
    entry = { value: build(), build };
    registry.__collabmintDomainStores.set("overrides", entry);
  }
  return entry.value as Overrides;
}

export const memberKey = (campId: string, personId: string) => `${campId}:${personId}`;

export const isBlocked = (campId: string, personId: string) => overrides().blocked.has(memberKey(campId, personId));

export function campStatusOf(campId: string): { status: CampStatus; graceEndsAt?: string } {
  return overrides().campStatus.get(campId) ?? { status: "active" };
}

/** The camp's effective features: the plan's set, plus or minus platform overrides, minus features the admin switched off. */
export function effectiveFeatures(campId: string, planFeatures: FeatureKey[]): FeatureKey[] {
  const o = overrides();
  const set = new Set(planFeatures);
  const now = Date.now();
  for (const [feature, ov] of o.entitlements.get(campId) ?? []) {
    if (ov.expiresAt && Date.parse(ov.expiresAt) < now) continue;
    if (ov.enabled) set.add(feature);
    else set.delete(feature);
  }
  for (const f of o.disabledFeatures.get(campId) ?? []) set.delete(f);
  return [...set];
}

/** Camp-wide keys for one role after ADM-12 changes. */
export function roleKeysIn(campId: string, role: string, base: readonly string[]): string[] {
  const ov = overrides().roleGrants.get(`${campId}:${role}`);
  if (!ov) return [...base];
  return [...new Set([...base.filter((k) => !ov.removed.includes(k)), ...ov.added])];
}
