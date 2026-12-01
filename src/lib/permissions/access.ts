// The access model mirrored from GET /camps/{campId}/me/access (docs/api-contract.md). The server enforces;
// these helpers only decide what the UI hides or disables.

export type Scope =
  { type: "camp" } | { type: "committee" | "group" | "household" | "bus" | "delegation" | "event" | "facility"; id: string };

export type PermissionGrant = { key: string; scope: Scope };
export type BlockedReason = { key: string; reason: string; scope?: Scope };

export type Access = {
  roles: { role: string; scope: Scope }[];
  permissions: PermissionGrant[];
  blocked: BlockedReason[];
  flags: { isVerifiedAdult: boolean; isMinor: boolean };
  version: number;
};

const sameScope = (a: Scope, b: Scope) => a.type === b.type && (a.type === "camp" || ("id" in b && a.id === b.id));

/** Camp-wide grants satisfy any scope; scoped grants must match exactly. */
export function can(access: Access, key: string, scope: Scope = { type: "camp" }): boolean {
  return access.permissions.some((g) => g.key === key && (g.scope.type === "camp" || sameScope(g.scope, scope)));
}

export function blockedReason(access: Access, key: string, scope?: Scope): string | undefined {
  return access.blocked.find((b) => b.key === key && (!b.scope || !scope || sameScope(b.scope, scope)))?.reason;
}

export function hasRole(access: Access, role: string): boolean {
  return access.roles.some((r) => r.role === role);
}
