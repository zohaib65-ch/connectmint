import "server-only";
import { api, ApiError } from "@/lib/api";
import type { Result } from "@/lib/api/problem";
import type {
  DirectoryGroups,
  DirectoryGroupsQuery,
  DirectoryHouseholdsQuery,
  DirectoryPeople,
  DirectoryPeopleQuery,
  HouseholdProfile,
  HouseholdRow,
  InviteTarget,
  Paged,
  PersonProfile,
} from "@/lib/api/domains/directory/types";
import { getSession } from "@/lib/auth/session";

async function result<T>(call: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await call() };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

export const getPeople = async (campId: string, q: DirectoryPeopleQuery): Promise<Result<DirectoryPeople>> => {
  const s = await getSession();
  return result(() => api.directoryPeople(s, campId, q));
};

export const getPerson = async (campId: string, personId: string): Promise<Result<PersonProfile>> => {
  const s = await getSession();
  return result(() => api.directoryPerson(s, campId, personId));
};

export const getHouseholds = async (campId: string, q: DirectoryHouseholdsQuery): Promise<Result<Paged<HouseholdRow>>> => {
  const s = await getSession();
  return result(() => api.directoryHouseholds(s, campId, q));
};

export const getHousehold = async (campId: string, householdId: string): Promise<Result<HouseholdProfile>> => {
  const s = await getSession();
  return result(() => api.directoryHousehold(s, campId, householdId));
};

export const getGroups = async (campId: string, q: DirectoryGroupsQuery): Promise<Result<DirectoryGroups>> => {
  const s = await getSession();
  return result(() => api.directoryGroups(s, campId, q));
};

/** Invite targets are optional decoration: on failure the Invite button simply doesn't show. */
export async function getInviteTargets(campId: string, forPersonId: string): Promise<InviteTarget[]> {
  const s = await getSession();
  const r = await result(() => api.directoryInviteTargets(s, campId, forPersonId));
  return r.ok ? r.data.items : [];
}
