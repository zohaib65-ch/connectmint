import type { Session } from "../../contract";
import type { Achievement, CatalogueItem, LedgerEntry, LedgerQuery, Redemption, RedemptionStatus, RewardBalance, RewardRules } from "./types";

export interface RewardsApi {
  // GET /camps/{campId}/rewards/me
  rewardsMe(session: Session, campId: string): Promise<RewardBalance>;
  // GET /camps/{campId}/rewards/me/ledger
  rewardsLedger(session: Session, campId: string, q: LedgerQuery): Promise<{ items: LedgerEntry[]; total: number }>;
  // GET /camps/{campId}/rewards/me/achievements
  rewardsAchievements(session: Session, campId: string): Promise<{ items: Achievement[] }>;
  // GET /camps/{campId}/rewards/me/redemptions
  myRedemptions(session: Session, campId: string, q: { status?: RedemptionStatus; page: number; limit: number }): Promise<{ items: Redemption[]; total: number }>;
  // GET /camps/{campId}/rewards/catalogue
  rewardsCatalogue(session: Session, campId: string, q: { page: number; limit: number }): Promise<{ items: CatalogueItem[]; total: number }>;
  // POST /camps/{campId}/rewards/redemptions (Idempotency-Key)
  redeemReward(session: Session, campId: string, input: { itemId: string; expectedCost: number }, key: string): Promise<{ redemption: Redemption; balance: number; heldPoints: number }>;
  // POST /camps/{campId}/rewards/redemptions/{redemptionId}/cancel (If-Match, Idempotency-Key)
  cancelRedemption(session: Session, campId: string, redemptionId: string, version: number, key: string): Promise<{ redemption: Redemption; balance: number }>;
  // GET /camps/{campId}/rewards/rules
  rewardRules(session: Session, campId: string): Promise<RewardRules>;
  // RWD-02 folded into RWD-01 (rewards.manage)
  // GET /camps/{campId}/rewards/redemptions
  manageRedemptions(session: Session, campId: string, q: { status?: RedemptionStatus; page: number; limit: number }): Promise<{ items: Redemption[]; total: number }>;
  // POST /camps/{campId}/rewards/redemptions/{redemptionId}/decision (If-Match, Idempotency-Key). "approve" is proposed.
  decideRedemption(session: Session, campId: string, redemptionId: string, input: { decision: "approve" | "fulfil" | "decline"; reason?: string }, version: number, key: string): Promise<Redemption>;
}
