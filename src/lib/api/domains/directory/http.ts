import "server-only";
import { get, post } from "../../http/core";
import type { DirectoryApi } from "./contract";

function qs(params: Record<string, string | number | string[] | undefined>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === "") continue;
    if (Array.isArray(value)) for (const v of value) sp.append(key, v);
    else sp.set(key, String(value));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export const directoryHttp: DirectoryApi = {
  directoryPeople: (s, campId, q) => get(s, `/camps/${campId}/directory/people${qs({ ...q })}`),
  directoryPerson: (s, campId, personId) => get(s, `/camps/${campId}/directory/people/${encodeURIComponent(personId)}`),
  directoryHouseholds: (s, campId, q) => get(s, `/camps/${campId}/directory/households${qs({ ...q })}`),
  directoryHousehold: (s, campId, id) => get(s, `/camps/${campId}/directory/households/${encodeURIComponent(id)}`),
  // Child names and ages: `request()` in http/core.ts always fetches with `cache: "no-store"`, so this response is
  // never kept in Next's data cache; the server also answers `Cache-Control: no-store`, and public/sw.js never
  // caches /children paths. Never log, cache or forward this payload.
  directoryHouseholdChildren: (s, campId, id) => get(s, `/camps/${campId}/households/${encodeURIComponent(id)}/children`),
  directoryGroups: (s, campId, q) => get(s, `/camps/${campId}/directory/groups${qs({ ...q })}`),
  directoryInviteTargets: (s, campId, forPersonId) => get(s, `/camps/${campId}/me/invite-targets${qs({ forPersonId })}`),
  directoryInvite: (s, campId, personId, input) =>
    post(s, `/camps/${campId}/directory/people/${encodeURIComponent(personId)}/invites`, input),
  requestIntroduction: (s, campId, input) => post(s, `/camps/${campId}/introductions`, input),
};
