import "server-only";
import { del, get, post, request } from "../../http/core";
import type { MapApi } from "./contract";
import type { CampMap, MapVersion } from "./types";

const v = (campId: string, versionId?: string) => `/camps/${campId}/map/versions${versionId ? `/${encodeURIComponent(versionId)}` : ""}`;

/**
 * The backend returns camp-scoped paths (…/map/versions/{id}/image and …/file, session cookie). The browser loads
 * them from the API origin, so relative paths are resolved against NEXT_PUBLIC_API_URL. The backend's own
 * `previewImageUrl` (and `?page=n` for later pages) is always used; there is no placeholder in real mode.
 */
function abs(url: string): string;
function abs(url: string | undefined): string | undefined;
function abs(url: string | undefined) {
  if (!url || /^[a-z]+:/i.test(url)) return url;
  const base = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "");
  return `${base}${url.startsWith("/") ? "" : "/"}${url}`;
}

const campMapUrls = (m: CampMap | null): CampMap | null =>
  m
    ? {
        ...m,
        imageUrl: abs(m.imageUrl),
        previewImageUrl: abs(m.previewImageUrl),
        pagePreviewUrls: m.pagePreviewUrls?.map((u) => abs(u)),
        fileUrl: abs(m.fileUrl),
      }
    : null;

const versionUrls = (x: MapVersion): MapVersion => ({ ...x, url: abs(x.url), previewImageUrl: abs(x.previewImageUrl) });

export const mapHttp: MapApi = {
  campMap: async (s, campId) => {
    const out = await get<{ map: CampMap | null }>(s, `/camps/${campId}/map`);
    return { map: campMapUrls(out.map) };
  },
  mapVersions: async (s, campId) => {
    const out = await get<{ items: MapVersion[] }>(s, v(campId));
    return { items: out.items.map(versionUrls) };
  },
  mapVersion: async (s, campId, id) => versionUrls(await get<MapVersion>(s, v(campId, id))),
  createMapVersion: async (s, campId, input) => versionUrls(await post<MapVersion>(s, v(campId), input)),
  publishMapVersion: (s, campId, id, input, ifMatch) =>
    request<MapVersion>(s, "POST", `${v(campId, id)}/publish`, input, ifMatch).then((r) => versionUrls(r.data)),
  deleteMapVersion: (s, campId, id) => del(s, v(campId, id)),
};
