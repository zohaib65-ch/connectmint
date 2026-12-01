import "server-only";
import { forbidden, problem, validation } from "../../errors";
import { accessIn, defineDomainStore, delay } from "../../mock/core";
import { store } from "../../mock/store";
import type { PrivacyApi } from "./contract";
import type { PrivacySettings, VisibleField } from "./types";

type Stored = Omit<PrivacySettings, "etag"> & { version: number };

const allOff = (): Record<VisibleField, boolean> => ({
  photo: false,
  houseNumber: false,
  phone: false,
  email: false,
  bio: false,
  interests: false,
  householdNames: false,
});

/** Exported for the directory mock: it filters people and fields through these settings. */
export const privacyDb = defineDomainStore("privacy", () => {
  const settings = new Map<string, Stored>();
  for (const p of store().people) {
    for (const m of p.memberships) {
      settings.set(`${m.campId}:${p.id}`, {
        directory: p.directoryVisible ? "listed" : "hidden",
        fields: p.directoryVisible
          ? {
              ...allOff(),
              photo: true,
              houseNumber: true,
              bio: true,
              interests: true,
              phone: p.id === "u_noor",
              email: p.id === "u_noor" || p.id === "u_daniel",
            }
          : allOff(),
        messageAudience: "groups",
        version: 1,
      });
    }
  }
  const children = new Map<string, { showName: boolean; showAge: boolean; version: number }>();
  for (const h of store().households)
    for (const c of h.children) children.set(c.id, { showName: c.visibleToNeighbours, showAge: c.visibleToNeighbours, version: 1 });
  return { settings, children };
});

export function privacyOf(campId: string, personId: string): Stored {
  return (
    privacyDb().settings.get(`${campId}:${personId}`) ?? { directory: "hidden", fields: allOff(), messageAudience: "admins", version: 1 }
  );
}

const etagOf = (v: number) => `W/"${v}"`;
const stale = () =>
  problem(412, "precondition_failed", "Settings changed", "Your settings changed on another device. Review them and save again.");

function householdOf(session: Parameters<typeof accessIn>[0], campId: string) {
  const { person, camp } = accessIn(session, campId);
  const householdId = person.memberships.find((m) => m.campId === camp.id)?.householdId;
  if (!householdId) throw forbidden("Privacy settings are for residents. Your camp admin manages what others see about you.");
  const household = store().households.find((h) => h.id === householdId)!;
  return { person, camp, household };
}

export const privacyMock: PrivacyApi = {
  async privacySettings(session, campId) {
    await delay();
    const { person } = householdOf(session, campId);
    const { version, ...rest } = privacyOf(campId, person.id);
    return { ...rest, etag: etagOf(version) };
  },
  async updatePrivacySettings(session, campId, input, ifMatch) {
    await delay();
    const { person } = householdOf(session, campId);
    const current = privacyOf(campId, person.id);
    if (ifMatch !== etagOf(current.version)) throw stale();
    if (input.directory !== "listed" && input.directory !== "hidden")
      throw validation([{ field: "directory", code: "required", message: "Choose whether you're listed." }]);
    const next: Stored = {
      directory: input.directory,
      fields: { ...allOff(), ...input.fields },
      messageAudience: input.messageAudience,
      version: current.version + 1,
    };
    privacyDb().settings.set(`${campId}:${person.id}`, next);
    const { version, ...rest } = next;
    return { ...rest, etag: etagOf(version) };
  },
  async childrenVisibility(session, campId) {
    await delay();
    const { household, person, camp } = householdOf(session, campId);
    const roles = person.memberships.find((m) => m.campId === camp.id)?.roles ?? [];
    if (!roles.includes("guardian")) return { children: [], etag: etagOf(0) };
    const db = privacyDb().children;
    const version = household.children.reduce((sum, c) => sum + (db.get(c.id)?.version ?? 1), 0);
    return {
      children: household.children.map((c) => ({
        childId: c.id,
        firstName: c.firstName,
        age: c.age,
        showName: db.get(c.id)?.showName ?? false,
        showAge: db.get(c.id)?.showAge ?? false,
      })),
      etag: etagOf(version),
    };
  },
  async updateChildrenVisibility(session, campId, input, ifMatch) {
    const current = await privacyMock.childrenVisibility(session, campId);
    if (ifMatch !== current.etag) throw stale();
    const db = privacyDb().children;
    for (const change of input) {
      if (!current.children.some((c) => c.childId === change.childId)) throw forbidden();
      const prev = db.get(change.childId);
      db.set(change.childId, { showName: change.showName, showAge: change.showAge, version: (prev?.version ?? 1) + 1 });
    }
    return privacyMock.childrenVisibility(session, campId);
  },
};
