import "server-only";
import { get, post, put, request } from "../../http/core";
import type { CampLinkApi } from "./contract";

const c = (id: string) => `/households/${encodeURIComponent(id)}/campconnect`;

export const campLinkHttp: CampLinkApi = {
  campLink: (s, id) => get(s, c(id)),
  connectCamp: (s, id, campId, shares) => post(s, c(id), { campId, shares }),
  setCampShares: (s, id, shares, version) => put(s, `${c(id)}/shares`, { shares }, String(version)),
  disconnectCamp: (s, id, version) => request(s, "DELETE", c(id), undefined, String(version)).then((r) => r.data as never),
  campCoordination: (s, id, from) => get(s, `${c(id)}/coordination?from=${encodeURIComponent(from)}`),
};
