import "server-only";
import { api } from "@/lib/api";
import type { LedgerType } from "@/lib/api/domains/rewards/types";
import { load } from "../common/server";

// Server Component loader for RWD-01: balance, rules and redemptions always; the open tab's data only.

export type RewardsTab = "redeem" | "history" | "achievements";
export const PAGE_SIZE = 15;

export const getRewards = (campId: string, tab: RewardsTab, q: { type?: LedgerType; from?: string; to?: string; page: number }, canManage = false) =>
  load(async (s) => {
    const [me, rules, redemptions, catalogue, ledger, achievements, toHandle] = await Promise.all([
      api.rewardsMe(s, campId),
      api.rewardRules(s, campId),
      api.myRedemptions(s, campId, { page: 1, limit: 50 }),
      tab === "redeem" ? api.rewardsCatalogue(s, campId, { page: 1, limit: 50 }) : null,
      tab === "history" ? api.rewardsLedger(s, campId, { ...q, limit: PAGE_SIZE }) : null,
      tab === "achievements" ? api.rewardsAchievements(s, campId) : null,
      // RWD-02 folded in: managers see camp-wide redemptions waiting for a decision.
      canManage ? Promise.all([api.manageRedemptions(s, campId, { status: "pending", page: 1, limit: 50 }), api.manageRedemptions(s, campId, { status: "approved", page: 1, limit: 50 })]) : null,
    ]);
    // Pending and approved first, then the last five decided ones.
    const open = redemptions.items.filter((r) => r.status === "pending" || r.status === "approved");
    const done = redemptions.items.filter((r) => r.status !== "pending" && r.status !== "approved").slice(0, 5);
    return { me, rules, redemptions: [...open, ...done], catalogue, ledger, achievements, toHandle: toHandle ? [...toHandle[0].items, ...toHandle[1].items] : null };
  });
