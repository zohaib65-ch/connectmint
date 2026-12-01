import "server-only";
import { del, get, post, request } from "../../http/core";
import type { MapApi } from "./contract";
import type { MapVersion } from "./types";

const v = (campId: string, versionId?: string) => `/camps/${campId}/map/versions${versionId ? `/${encodeURIComponent(versionId)}` : ""}`;

export const mapHttp: MapApi = {
  campMap: (s, campId) => get(s, `/camps/${campId}/map`),
  mapVersions: (s, campId) => get(s, v(campId)),
  mapVersion: (s, campId, id) => get(s, v(campId, id)),
  createMapVersion: (s, campId, input) => post(s, v(campId), input),
  publishMapVersion: (s, campId, id, input, ifMatch) =>
    request<MapVersion>(s, "POST", `${v(campId, id)}/publish`, input, ifMatch).then((r) => r.data),
  deleteMapVersion: (s, campId, id) => del(s, v(campId, id)),
};
