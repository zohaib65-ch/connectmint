import "server-only";
import type { Session } from "../../contract";
import { get, patch, post, request } from "../../http/core";
import type { DelegationsApi } from "./contract";

const c = (campId: string) => `/camps/${encodeURIComponent(campId)}`;
const e = encodeURIComponent;
const postIf = <T>(s: Session, path: string, body: unknown, version: number) =>
  request<T>(s, "POST", path, body, String(version)).then((r) => r.data);

export const delegationsHttp: DelegationsApi = {
  delegationOptions: (s, campId) => get(s, `${c(campId)}/delegation-areas`),
  delegations: (s, campId, q) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== "") p.set(k, String(v));
    return get(s, `${c(campId)}/delegations${p.size ? `?${p}` : ""}`);
  },
  delegation: (s, campId, id) => get(s, `${c(campId)}/delegations/${e(id)}`),
  appointDelegation: (s, campId, input) => post(s, `${c(campId)}/delegations`, input),
  activateDelegation: (s, campId, id, version) => postIf(s, `${c(campId)}/delegations/${e(id)}/activate`, {}, version),
  updateDelegation: (s, campId, id, change, version) => patch(s, `${c(campId)}/delegations/${e(id)}`, change, String(version)),
  transferDelegation: (s, campId, id, input, version) => postIf(s, `${c(campId)}/delegations/${e(id)}/transfer`, input, version),
  revokeDelegation: (s, campId, id, reason, version) => postIf(s, `${c(campId)}/delegations/${e(id)}/revoke`, { reason }, version),
  myDelegations: (s, campId) => get(s, `${c(campId)}/me/delegations`),
  myDelegation: (s, campId, id) => get(s, `${c(campId)}/me/delegations/${e(id)}`),
  assistantCandidates: (s, campId, id) => get(s, `${c(campId)}/me/delegations/${e(id)}/assistant-candidates`),
};
