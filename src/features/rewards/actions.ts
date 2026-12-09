"use server";

import { z } from "zod";
import { api } from "@/lib/api";
import { runAction, zCamp, zId, zKey, zVer } from "../common/server";

export async function redeemAction(input: unknown) {
  return runAction(zCamp.extend({ itemId: zId, expectedCost: z.number().int().min(0), key: zKey }), input, (d, s) =>
    api.redeemReward(s, d.campId, { itemId: d.itemId, expectedCost: d.expectedCost }, d.key),
  );
}

export async function cancelRedemptionAction(input: unknown) {
  return runAction(zCamp.extend({ redemptionId: zId, version: zVer, key: zKey }), input, (d, s) => api.cancelRedemption(s, d.campId, d.redemptionId, d.version, d.key));
}

export async function decideRedemptionAction(input: unknown) {
  return runAction(zCamp.extend({ redemptionId: zId, decision: z.enum(["approve", "fulfil", "decline"]), reason: z.string().max(300).optional(), version: zVer, key: zKey }), input, (d, s) =>
    api.decideRedemption(s, d.campId, d.redemptionId, { decision: d.decision, reason: d.reason }, d.version, d.key),
  );
}
