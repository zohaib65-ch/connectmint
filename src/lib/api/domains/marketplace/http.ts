import "server-only";
import { get } from "../../http/core";
import { enc, qs, send } from "../../http/helpers";
import type { MarketplaceApi } from "./contract";

const m0 = (campId: string) => `/camps/${campId}/marketplace`;

export const marketplaceHttp: MarketplaceApi = {
  marketplaceListings: (s, campId, q) => get(s, `${m0(campId)}/listings${qs(q)}`),
  marketplaceListing: (s, campId, id) => get(s, `${m0(campId)}/listings/${enc(id)}`),
  sendContactRequest: (s, campId, id, input, key) => send(s, "POST", `${m0(campId)}/listings/${enc(id)}/contact-requests`, input, { key }),
  myContactRequests: (s, campId, q) => get(s, `${m0(campId)}/contact-requests/mine${qs(q)}`),
  withdrawContactRequest: (s, campId, id, version, key) => send(s, "POST", `${m0(campId)}/contact-requests/${enc(id)}/withdraw`, undefined, { version, key }),
  marketplaceStaff: (s, campId, q) => get(s, `${m0(campId)}/staff${qs(q)}`),
  marketplaceFacets: (s, campId) => get(s, `${m0(campId)}/facets`),
};
