import "server-only";
import { get } from "../../http/core";
import { enc, qs, send } from "../../http/helpers";
import type { RewardsApi } from "./contract";

const r0 = (campId: string) => `/camps/${campId}/rewards`;

export const rewardsHttp: RewardsApi = {
  rewardsMe: (s, campId) => get(s, `${r0(campId)}/me`),
  rewardsLedger: (s, campId, q) => get(s, `${r0(campId)}/me/ledger${qs(q)}`),
  rewardsAchievements: (s, campId) => get(s, `${r0(campId)}/me/achievements`),
  myRedemptions: (s, campId, q) => get(s, `${r0(campId)}/me/redemptions${qs(q)}`),
  rewardsCatalogue: (s, campId, q) => get(s, `${r0(campId)}/catalogue${qs(q)}`),
  redeemReward: (s, campId, input, key) => send(s, "POST", `${r0(campId)}/redemptions`, input, { key }),
  cancelRedemption: (s, campId, id, version, key) => send(s, "POST", `${r0(campId)}/redemptions/${enc(id)}/cancel`, undefined, { version, key }),
  rewardRules: (s, campId) => get(s, `${r0(campId)}/rules`),
  manageRedemptions: (s, campId, q) => get(s, `${r0(campId)}/redemptions${qs(q)}`),
  decideRedemption: (s, campId, id, input, version, key) => send(s, "POST", `${r0(campId)}/redemptions/${enc(id)}/decision`, input, { version, key }),
};
