// Coordinator delegations (ADM-13…15, COO-01/02). Mirrors docs/api-contract.md § Delegations.

import type { Money } from "../../types";
import type { FeatureKey } from "@/lib/entitlements/plans";
import type { DelegationAreaKey, FunctionKey } from "@/lib/permissions/delegation-keys";

export type DelegationStatus = "scheduled" | "active" | "expired" | "revoked";

export type Delegation = {
  id: string;
  person: { id: string; name: string; house?: string };
  area: DelegationAreaKey;
  areaLabel: string;
  customName?: string;
  committee?: { id: string; name: string };
  mode: "full" | "custom";
  keys: FunctionKey[];
  limit?: Money;
  used?: Money;
  startsAt: string;
  expiresAt?: string;
  status: DelegationStatus;
  appointedBy: string;
  parentId?: string;
  allowAssistants: boolean;
  assistants: { id: string; name: string; status: DelegationStatus }[];
  endReason?: string;
  endedAt?: string;
  version: number;
};

export type DelegationQuery = { status?: DelegationStatus; area?: string; q?: string; page?: number };
export type DelegationPage = {
  items: Delegation[];
  total: number;
  page: number;
  pageSize: number;
  counts: Record<DelegationStatus, number>;
};

export type DelegationActivity = { id: string; at: string; actor: string; action: string; target?: string };
export type DelegationHistory = { id: string; at: string; actor: string; action: string; reason?: string; change?: string };
export type DelegationDetail = Delegation & { history: DelegationHistory[]; activity: DelegationActivity[] };

export type AreaOption = {
  key: DelegationAreaKey;
  label: string;
  description: string;
  keys: FunctionKey[];
  requiresCommittee: boolean;
  locked?: FeatureKey;
};
export type DelegationOptions = { areas: AreaOption[]; committees: { id: string; name: string }[]; currency: string };

export type AppointInput = {
  personId: string;
  area: DelegationAreaKey;
  customName?: string;
  committeeId?: string;
  mode: "full" | "custom";
  keys: FunctionKey[];
  limitMinor?: number;
  startsOn: string;
  expiresOn?: string;
  allowAssistants: boolean;
  parentId?: string;
  note?: string;
};

export type DelegationChange = { keys?: FunctionKey[]; limitMinor?: number | null; expiresOn?: string | null; reason: string };

/** COO-02 tool tile: one per held function key. `locked` means the area's module isn't in the camp's plan. */
export type CoordinatorTile = { key: FunctionKey; label: string; description: string; count?: number; href?: string; locked?: FeatureKey };
export type MyDelegation = Delegation & { tiles: CoordinatorTile[]; activity: DelegationActivity[] };
