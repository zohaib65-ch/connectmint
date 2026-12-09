// Delegation store (batch 10). The admin mock reads it for ADM-01 counts and ADM-02 scoped roles.

import "server-only";
import { defineDomainStore } from "../../mock/core";
import { delegationActivitySeed, delegationSeed, starterDelegation, type SeedDelegation } from "@/demo-data/delegations";
import { areaByKey } from "@/lib/permissions/delegation-keys";
import type { DelegationStatus } from "./types";

const DAY = 86_400_000;

export type StoredDelegation = Omit<SeedDelegation, "startDay" | "expiresDay" | "endedDay" | "status"> & {
  status: DelegationStatus;
  startsAt: string;
  expiresAt?: string;
  endedAt?: string;
  areaLabel: string;
  allowAssistants: boolean;
  version: number;
  history: { id: string; at: string; actor: string; action: string; reason?: string; change?: string }[];
};

function build() {
  const now = Date.now();
  const iso = (d: number) => new Date(now + d * DAY).toISOString();
  const delegations = [...delegationSeed, starterDelegation].map<StoredDelegation>((d) => {
    const { startDay, expiresDay, endedDay, ...rest } = d;
    const startsAt = iso(startDay);
    return {
      ...rest,
      startsAt,
      expiresAt: expiresDay !== undefined ? iso(expiresDay) : undefined,
      endedAt: endedDay !== undefined ? iso(endedDay) : undefined,
      areaLabel: d.customName ?? areaByKey(d.area)?.label ?? d.area,
      allowAssistants: d.keys.includes("assistants.assign"),
      version: 1,
      history: [
        { id: `${d.id}_h1`, at: startsAt, actor: d.appointedBy, action: d.status === "scheduled" ? "Appointed (scheduled)" : "Appointed" },
        ...(d.status === "revoked" && endedDay !== undefined
          ? [{ id: `${d.id}_h2`, at: iso(endedDay), actor: "Aiko Tanaka", action: "Revoked", reason: d.endReason }]
          : []),
        ...(d.status === "expired" && endedDay !== undefined
          ? [{ id: `${d.id}_h2`, at: iso(endedDay), actor: "System", action: "Expired" }]
          : []),
      ],
    };
  });
  return {
    delegations,
    activity: delegationActivitySeed.map((a, i) => ({
      id: `act_${i}`,
      delegationId: a.delegationId,
      at: new Date(now - a.minutesAgo * 60_000).toISOString(),
      actor: a.actor,
      action: a.action,
      target: a.target,
    })),
    /** Scenario timers already started (see demo-data/delegations.ts). */
    timers: new Set<string>(),
    seq: 100,
  };
}

export const delegationDb = defineDomainStore("delegations", build);
