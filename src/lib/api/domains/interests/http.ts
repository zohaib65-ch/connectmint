import "server-only";
import { get, put } from "../../http/core";
import type { InterestsApi } from "./contract";
import type { Interest } from "./types";

export const interestsHttp: InterestsApi = {
  interestCatalog: (s, campId) => get<{ items: Interest[] }>(s, `/camps/${campId}/interests`).then((r) => r.items),
  myInterests: (s, campId) => get<{ ids: string[] }>(s, `/camps/${campId}/me/interests`).then((r) => r.ids),
  updateMyInterests: (s, campId, ids) => put<{ ids: string[] }>(s, `/camps/${campId}/me/interests`, { ids }).then((r) => r.ids),
};
