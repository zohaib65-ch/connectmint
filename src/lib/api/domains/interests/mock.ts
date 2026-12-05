import "server-only";
import { forbidden, validation } from "../../errors";
import { accessIn, defineDomainStore, delay } from "../../mock/core";
import type { InterestsApi } from "./contract";
import { interestCatalog, seededSelections } from "@/demo-data/interests";
import { MAX_INTERESTS } from "./types";

/** Exported for the directory mock, which shows interests a person made visible. */
export const interestsDb = defineDomainStore("interests", () => ({
  catalog: new Map([
    ["camp_alder", structuredClone(interestCatalog)],
    ["camp_birch", structuredClone(interestCatalog)],
  ]),
  selections: new Map(Object.entries(seededSelections).map(([k, v]) => [`camp_alder:${k}`, [...v]])),
}));

function resident(session: Parameters<typeof accessIn>[0], campId: string) {
  const { person, camp } = accessIn(session, campId);
  if (!person.memberships.find((m) => m.campId === camp.id)?.householdId) throw forbidden("Interests are for residents.");
  return person;
}

export const interestsMock: InterestsApi = {
  async interestCatalog(session, campId) {
    await delay();
    accessIn(session, campId);
    return interestsDb().catalog.get(campId) ?? [];
  },
  async myInterests(session, campId) {
    await delay();
    const person = resident(session, campId);
    const known = new Set((interestsDb().catalog.get(campId) ?? []).map((i) => i.id));
    return (interestsDb().selections.get(`${campId}:${person.id}`) ?? []).filter((id) => known.has(id));
  },
  async updateMyInterests(session, campId, ids) {
    await delay();
    const person = resident(session, campId);
    const unique = [...new Set(ids)];
    if (unique.length > MAX_INTERESTS) throw validation([{ field: "interests", code: "too_many", message: "Choose up to 30 interests." }]);
    const known = new Set((interestsDb().catalog.get(campId) ?? []).map((i) => i.id));
    if (unique.some((id) => !known.has(id)))
      throw validation([
        {
          field: "interests",
          code: "unknown_interest",
          message: "Some interests were removed by your camp. Check your choices and save again.",
        },
      ]);
    interestsDb().selections.set(`${campId}:${person.id}`, unique);
    return unique;
  },
};
