import "server-only";
import { get, put } from "../../http/core";
import type { PrivacyApi } from "./contract";

export const privacyHttp: PrivacyApi = {
  privacySettings: (s, campId) => get(s, `/camps/${campId}/me/privacy`),
  updatePrivacySettings: (s, campId, input, ifMatch) => put(s, `/camps/${campId}/me/privacy`, input, ifMatch),
  childrenVisibility: (s, campId) => get(s, `/camps/${campId}/me/children-visibility`),
  updateChildrenVisibility: (s, campId, input, ifMatch) => put(s, `/camps/${campId}/me/children-visibility`, { children: input }, ifMatch),
};
