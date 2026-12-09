// Rewards (docs/api-contract.md § Rewards). Points are integers. Entries are append-only; corrections are reversals.

export type LedgerType = "earn" | "redemption" | "reversal" | "adjustment";
export type RewardSourceType = "bus_shift" | "event_volunteer" | "committee_volunteer" | "achievement" | "redemption" | "manual";

export type LedgerEntry = {
  id: string;
  personId: string;
  type: LedgerType;
  /** Signed. */
  points: number;
  balanceAfter: number;
  occurredAt: string;
  source: { type: RewardSourceType; id?: string; label: string; href?: string };
  reversesEntryId?: string;
  reversedByEntryId?: string;
  reason?: string;
  actor?: { id: string; name: string };
};

/** "approved" is a proposed addition: approved but not yet handed over (points stay held). */
export type RedemptionStatus = "pending" | "approved" | "fulfilled" | "declined" | "cancelled";

export type Redemption = {
  id: string;
  item: { id: string; name: string };
  person: { id: string; name: string; houseNumber?: string };
  pointsCost: number;
  status: RedemptionStatus;
  requestedAt: string;
  decidedAt?: string;
  decidedBy?: { name: string };
  reason?: string;
  note?: string;
  ledgerEntryId: string;
  version: number;
};

export type UnavailableReason = "out_of_stock" | "limit_reached" | "insufficient_points";

export type CatalogueItem = {
  id: string;
  name: string;
  description: string;
  imageUrl?: string;
  pointsCost: number;
  stock: number | null;
  perPersonLimit: number | null;
  remainingForMe: number | null;
  requiresApproval: boolean;
  active: boolean;
  available: boolean;
  unavailableReason?: UnavailableReason;
  version: number;
};

export type Achievement = { id: string; name: string; description: string; icon: string; earnedAt?: string; progress?: { current: number; target: number } };

export type RewardBalance = { balance: number; heldPoints: number; lifetimeEarned: number };

export type RewardRules = { sources: { type: RewardSourceType; label: string; enabled: boolean; points: number }[]; version: number };

export type LedgerQuery = { type?: LedgerType; from?: string; to?: string; page: number; limit: number };
