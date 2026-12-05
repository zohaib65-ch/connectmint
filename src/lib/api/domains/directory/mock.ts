import "server-only";
import { can } from "@/lib/permissions/access";
import type { BlockedReason } from "@/lib/permissions/access";
import type { Problem } from "../../problem";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { blockedEitherWay, hasBlocked } from "../../mock/blocks";
import { accessIn, defineDomainStore, delay } from "../../mock/core";
import { store } from "../../mock/store";
import { interestsDb } from "../interests/mock";
import { privacyDb, privacyOf } from "../privacy/mock";
import type { VisibleField } from "../privacy/types";
import type { DirectoryApi } from "./contract";
import {
  extraHouseholds,
  extraPeople,
  groupDescriptions,
  profiles,
  seededGroupStatus,
  seededIntroductions,
  type DirectoryProfile,
} from "@/demo-data/directory";
import type {
  DirectoryGroup,
  DirectoryMembership,
  HouseholdAdult,
  InviteTarget,
  MembershipStatus,
  PersonCard,
  PersonProfile,
} from "./types";

const COOLDOWN_DAYS = 30;
const DAY = 86_400_000;

type Session = Parameters<typeof accessIn>[0];

/** One directory person: a resident adult (or a minor account, never shown) with their privacy choices. */
type DirPerson = {
  id: string;
  name: string;
  email: string;
  householdId: string;
  listed: boolean;
  minor: boolean;
  fields: Record<VisibleField, boolean>;
  messageAudience: "everyone" | "groups" | "admins";
  interests: string[];
  profile: DirectoryProfile;
};

type DirHousehold = { id: string; houseNumber: string; status: MembershipStatus; memberSince?: string; adultIds: string[] };

const db = defineDomainStore("directory", () => {
  const now = Date.now();
  return {
    introductions: new Map(
      seededIntroductions.map((i, n) => [
        `${i.from}:${i.to}`,
        { id: `intro_seed_${n}`, status: i.status, decidedAt: i.decidedDaysAgo === undefined ? undefined : now - i.decidedDaysAgo * DAY },
      ]),
    ) as Map<string, { id: string; status: "pending" | "declined" | "accepted"; decidedAt?: number }>,
    /** `${personId}:${type}:${id}` → invitation or request */
    groupStatus: new Map(seededGroupStatus.map((s) => [`${s.personId}:${s.type}:${s.id}`, s.status])) as Map<string, "pending" | "invited">,
    sequence: 0,
  };
});

const fieldsFrom = (list: VisibleField[]) =>
  Object.fromEntries(
    (["photo", "houseNumber", "phone", "email", "bio", "interests", "householdNames"] as VisibleField[]).map((f) => [f, list.includes(f)]),
  ) as Record<VisibleField, boolean>;

function peopleIn(campId: string): DirPerson[] {
  const selections = interestsDb().selections;
  const core: DirPerson[] = store()
    .people.map((p) => ({ p, m: p.memberships.find((m) => m.campId === campId) }))
    .filter(({ m }) => m?.householdId)
    .map(({ p, m }) => {
      const privacy = privacyOf(campId, p.id);
      return {
        id: p.id,
        name: p.name,
        email: p.email,
        householdId: m!.householdId!,
        listed: privacy.directory === "listed",
        minor: false,
        fields: privacy.fields,
        messageAudience: privacy.messageAudience,
        interests: selections.get(`${campId}:${p.id}`) ?? [],
        profile: profiles[p.id] ?? { memberSince: "2024-01-01" },
      };
    });
  if (campId !== "camp_alder") return core;
  const extras: DirPerson[] = extraPeople.map((x) => ({
    id: x.id,
    name: x.name,
    email: x.email,
    householdId: x.householdId,
    listed: x.listed,
    minor: Boolean(x.minor),
    fields: fieldsFrom(x.fields),
    messageAudience: x.messageAudience,
    interests: selections.get(`${campId}:${x.id}`) ?? x.interests,
    profile: x.profile,
  }));
  return [...core, ...extras];
}

function householdsIn(campId: string, people: DirPerson[]): DirHousehold[] {
  const core: DirHousehold[] = store()
    .households.filter((h) => h.campId === campId)
    .map((h) => ({
      id: h.id,
      houseNumber: h.houseNumber,
      status: h.status,
      memberSince: h.adultIds.map((id) => profiles[id]?.memberSince).find(Boolean),
      adultIds: h.adultIds,
    }));
  const extras: DirHousehold[] =
    campId === "camp_alder"
      ? extraHouseholds.map((h) => ({
          id: h.id,
          houseNumber: h.houseNumber,
          status: h.status,
          memberSince: h.memberSince,
          adultIds: people.filter((p) => p.householdId === h.id && !p.minor).map((p) => p.id),
        }))
      : [];
  return [...core, ...extras];
}

const natural = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true, sensitivity: "base" });

/** The caller, who must be a resident, camp admin or coordinator in this camp (403 for STF, CRW). */
function viewerIn(session: Session, campId: string) {
  const { person, camp, access } = accessIn(session, campId);
  const m = person.memberships.find((x) => x.campId === camp.id)!;
  if (!m.roles.some((r) => r === "resident" || r === "camp_admin" || r === "coordinator"))
    throw forbidden("The directory is for camp residents. Ask your camp admin if you need access.");
  const people = peopleIn(camp.id);
  return {
    person,
    camp,
    access,
    membership: m,
    people,
    households: householdsIn(camp.id, people),
    managesMembers: can(access, "members.manage"),
    isAdmin: m.roles.includes("camp_admin"),
  };
}
type Viewer = ReturnType<typeof viewerIn>;

/** Committee and group ids a person belongs to in this camp. */
function circlesOf(campId: string, personId: string): Set<string> {
  const s = store();
  return new Set([
    ...s.committees.filter((c) => c.campId === campId && c.memberIds.includes(personId)).map((c) => c.id),
    ...s.groups.filter((g) => g.campId === campId && g.memberIds.includes(personId)).map((g) => g.id),
  ]);
}

function canSee(viewer: Viewer, target: DirPerson, field: VisibleField): boolean {
  if ((field === "phone" || field === "email") && viewer.managesMembers) return true; // rule 3, DIRECTORY-4
  return target.fields[field];
}

function blockedFor(viewer: Viewer, target: DirPerson): BlockedReason[] {
  const first = target.name.split(" ")[0];
  if (hasBlocked(viewer.camp.id, viewer.person.id, target.id))
    return [{ key: "messages.send", reason: `You've blocked ${first}. Unblock them to send a message.` }];
  if (hasBlocked(viewer.camp.id, target.id, viewer.person.id))
    return [{ key: "messages.send", reason: `${target.name} isn't accepting messages from you.` }];
  return [];
}

function canMessage(viewer: Viewer, target: DirPerson): boolean {
  if (target.id === viewer.person.id || target.minor || !target.listed) return false;
  // Shared camp block list: no messages either way.
  if (blockedEitherWay(viewer.camp.id, viewer.person.id, target.id)) return false;
  if (target.messageAudience === "everyone" || viewer.isAdmin) return true;
  if (target.messageAudience === "admins") return false;
  if (target.householdId === viewer.membership.householdId) return true;
  const mine = circlesOf(viewer.camp.id, viewer.person.id);
  return [...circlesOf(viewer.camp.id, target.id)].some((id) => mine.has(id));
}

/** Memberships a person shows that the viewer may discover (invite-only groups only for their members). */
function membershipsOf(viewer: Viewer, personId: string): DirectoryMembership[] {
  const s = store();
  const campId = viewer.camp.id;
  const committees = s.committees
    .filter((c) => c.campId === campId && c.memberIds.includes(personId))
    .map((c): DirectoryMembership => ({ type: "committee", id: c.id, name: c.name, role: c.chairId === personId ? "Chair" : "Member" }));
  const groups = s.groups
    .filter((g) => g.campId === campId && g.memberIds.includes(personId))
    .filter((g) => g.privacy !== "invite_only" || g.memberIds.includes(viewer.person.id))
    .map((g): DirectoryMembership => ({ type: "group", id: g.id, name: g.name, role: g.ownerId === personId ? "Admin" : "Member" }));
  return [...committees, ...groups];
}

function houseOf(viewer: Viewer, p: DirPerson) {
  return viewer.households.find((h) => h.id === p.householdId)?.houseNumber;
}

function interestLabels(campId: string, ids: string[]) {
  const catalog = interestsDb().catalog.get(campId) ?? [];
  return ids.flatMap((id) => {
    const found = catalog.find((i) => i.id === id);
    return found ? [{ key: found.id, label: found.label }] : [];
  });
}

/** Listed adults only: opted-out people and minors never appear (rules 1 and 4). */
const listedAdults = (viewer: Viewer) => viewer.people.filter((p) => p.listed && !p.minor);

function findListed(viewer: Viewer, personId: string): DirPerson {
  const p = listedAdults(viewer).find((x) => x.id === personId);
  if (!p) throw notFound(); // opted-out, minor, missing or another camp: same 404
  return p;
}

function paginate<T>(rows: T[], page = 1, limit = 25) {
  const size = Math.min(Math.max(1, Math.floor(limit) || 25), 100);
  const current = Math.max(1, Math.floor(page) || 1);
  return { items: rows.slice((current - 1) * size, current * size), page: current, total: rows.length };
}

function introductionState(viewer: Viewer, targetId: string) {
  const intro = db().introductions.get(`${viewer.person.id}:${targetId}`);
  if (!intro) return {};
  if (intro.status === "pending") return { introductionStatus: "pending" as const };
  if (intro.status === "declined" && intro.decidedAt && Date.now() - intro.decidedAt < COOLDOWN_DAYS * DAY)
    return {
      introductionStatus: "declined" as const,
      introductionRetryAfter: new Date(intro.decidedAt + COOLDOWN_DAYS * DAY).toISOString().slice(0, 10),
    };
  return {};
}

function inviteTargetsFor(viewer: Viewer): InviteTarget[] {
  const s = store();
  const campId = viewer.camp.id;
  const me = viewer.person.id;
  const committees = s.committees.filter((c) => c.campId === campId && (c.chairId === me || viewer.isAdmin));
  return [
    ...s.groups.filter((g) => g.campId === campId && g.ownerId === me).map((g) => ({ type: "group" as const, id: g.id, name: g.name })),
    ...committees.map((c) => ({ type: "committee" as const, id: c.id, name: c.name })),
    ...s.events
      .filter((e) => e.campId === campId && e.status === "published" && committees.some((c) => c.id === e.committeeId && c.chairId === me))
      .map((e) => ({ type: "event" as const, id: e.id, name: e.title })),
  ];
}

/**
 * Who may see children's names and ages (D-045, open question DIRECTORY-1): the child's own household, camp admins
 * and the delegated children's/youth coordinator, the last two only for children whose guardian allowed it.
 * Everyone else, including other parents, gets an aggregate count only.
 */
function authorisedForChildren(viewer: Viewer, householdId: string): boolean {
  if (viewer.membership.householdId === householdId) return true;
  return viewer.isAdmin || viewer.membership.coordinatorArea === "children";
}

function findHousehold(viewer: Viewer, householdId: string) {
  const h = viewer.households.find((x) => x.id === householdId);
  if (!h) throw notFound();
  return h;
}

export const directoryMock: DirectoryApi = {
  async directoryPeople(session, campId, query) {
    await delay();
    const viewer = viewerIn(session, campId);
    const q = query.q?.trim().toLowerCase() ?? "";
    const house = query.house?.trim().toLowerCase();
    const wanted = (query.interest ?? []).slice(0, 5);
    const listed = listedAdults(viewer);

    const rows = listed
      .map((p) => {
        const houseNumber = canSee(viewer, p, "houseNumber") ? houseOf(viewer, p) : undefined;
        const interests = canSee(viewer, p, "interests") ? p.interests : [];
        return { p, houseNumber, interests, memberships: membershipsOf(viewer, p.id) };
      })
      .filter(({ p, houseNumber, interests, memberships }) => {
        // Search runs only over fields the viewer may see (rule 11).
        if (q && !p.name.toLowerCase().includes(q) && houseNumber?.toLowerCase() !== q) return false;
        if (house && houseNumber?.toLowerCase() !== house) return false;
        if (wanted.length && !wanted.every((id) => interests.includes(id))) return false;
        if (query.membership && !memberships.some((m) => `${m.type}:${m.id}` === query.membership)) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.houseNumber && b.houseNumber) return natural(a.houseNumber, b.houseNumber) || a.p.name.localeCompare(b.p.name);
        if (a.houseNumber || b.houseNumber) return a.houseNumber ? -1 : 1;
        return a.p.name.localeCompare(b.p.name);
      });

    const allInterests = new Set(listed.flatMap((p) => (canSee(viewer, p, "interests") ? p.interests : [])));
    const facetMemberships = new Map<string, { type: "committee" | "group"; id: string; name: string }>();
    for (const p of listed)
      for (const m of membershipsOf(viewer, p.id)) facetMemberships.set(`${m.type}:${m.id}`, { type: m.type, id: m.id, name: m.name });

    const page = paginate(rows, query.page, query.limit);
    return {
      ...page,
      items: page.items.map(({ p, houseNumber, memberships }): PersonCard => ({
        id: p.id,
        name: p.name,
        ...(houseNumber ? { houseNumber } : {}),
        memberships: memberships.slice(0, 2),
        canMessage: canMessage(viewer, p),
        blocked: blockedFor(viewer, p),
        youBlocked: hasBlocked(viewer.camp.id, viewer.person.id, p.id),
      })),
      facets: {
        interests: interestLabels(viewer.camp.id, [...allInterests]).sort((a, b) => a.label.localeCompare(b.label)),
        memberships: [...facetMemberships.values()].sort((a, b) => a.name.localeCompare(b.name)),
      },
    };
  },

  async directoryPerson(session, campId, personId) {
    await delay();
    const viewer = viewerIn(session, campId);
    const p = findListed(viewer, personId);
    const isSelf = p.id === viewer.person.id;
    const blocked = isSelf ? [] : blockedFor(viewer, p);
    const houseNumber = canSee(viewer, p, "houseNumber") ? houseOf(viewer, p) : undefined;
    const person: PersonProfile["person"] = { id: p.id, name: p.name, memberSince: p.profile.memberSince };
    if (houseNumber) Object.assign(person, { houseNumber, householdId: p.householdId });
    if (canSee(viewer, p, "bio") && p.profile.bio) person.bio = p.profile.bio;
    if (canSee(viewer, p, "phone") && p.profile.phone) person.phone = p.profile.phone;
    if (canSee(viewer, p, "email")) person.email = p.email;
    const interests = canSee(viewer, p, "interests") ? interestLabels(viewer.camp.id, p.interests) : undefined;
    const reachable = !isSelf && blocked.length === 0;
    const messageable = canMessage(viewer, p);
    return {
      person,
      ...(interests?.length ? { interests } : {}),
      memberships: membershipsOf(viewer, p.id),
      viewer: {
        isSelf,
        canMessage: messageable,
        canInvite: reachable && !p.profile.invitesOff,
        canIntroduce: reachable && !messageable && p.profile.introductions !== false,
        ...(isSelf ? {} : introductionState(viewer, p.id)),
        blocked,
        youBlocked: !isSelf && hasBlocked(viewer.camp.id, viewer.person.id, p.id),
      },
    };
  },

  async directoryHouseholds(session, campId, query) {
    await delay();
    const viewer = viewerIn(session, campId);
    const q = query.q?.trim().toLowerCase() ?? "";
    const house = query.house?.trim().toLowerCase();
    const listed = new Map(listedAdults(viewer).map((p) => [p.id, p]));
    const rows = viewer.households
      .filter((h) => {
        const names = h.adultIds.flatMap((id) => (listed.has(id) ? [listed.get(id)!.name.toLowerCase()] : []));
        if (q && h.houseNumber.toLowerCase() !== q && !names.some((n) => n.includes(q))) return false;
        if (house && h.houseNumber.toLowerCase() !== house) return false;
        if (query.status && viewer.managesMembers && h.status !== query.status) return false;
        return true;
      })
      .sort((a, b) => (query.sort === "-house" ? -1 : 1) * natural(a.houseNumber, b.houseNumber))
      .map((h) => ({
        id: h.id,
        houseNumber: h.houseNumber,
        adults: h.adultIds.map((id) => {
          const p = listed.get(id);
          return p ? { personId: p.id, name: p.name, optedIn: true } : { optedIn: false };
        }),
        adultCount: h.adultIds.length,
        ...(viewer.managesMembers ? { membershipStatus: h.status } : {}),
      }));
    return paginate(rows, query.page, query.limit);
  },

  async directoryHousehold(session, campId, householdId) {
    await delay();
    const viewer = viewerIn(session, campId);
    const h = findHousehold(viewer, householdId);
    const listed = new Map(listedAdults(viewer).map((p) => [p.id, p]));
    const adults: HouseholdAdult[] = h.adultIds.map((id) => {
      const p = listed.get(id);
      return p ? { personId: p.id, name: p.name, optedIn: true, canMessage: canMessage(viewer, p) } : { optedIn: false, canMessage: false };
    });
    return {
      id: h.id,
      houseNumber: h.houseNumber,
      membershipStatus: h.status,
      ...(h.memberSince ? { memberSince: h.memberSince } : {}),
      adults,
      adultCount: h.adultIds.length,
      // Aggregate only: how many children, never who. Viewers who may see names get them from the children endpoint.
      childCount: store().households.find((x) => x.id === h.id)?.children.length ?? 0,
      viewer: { canViewChildren: authorisedForChildren(viewer, h.id), isOwnHousehold: viewer.membership.householdId === h.id },
    };
  },

  async directoryHouseholdChildren(session, campId, householdId) {
    await delay();
    const viewer = viewerIn(session, campId);
    const h = findHousehold(viewer, householdId);
    if (!authorisedForChildren(viewer, h.id)) throw forbidden();
    const own = viewer.membership.householdId === h.id;
    const children = store().households.find((x) => x.id === h.id)?.children ?? [];
    const approvals = privacyDb().children;
    return {
      items: children.flatMap((c) => {
        const a = approvals.get(c.id);
        if (own) return [{ id: c.id, firstName: c.firstName, age: c.age }];
        if (!a?.showName) return []; // no approval: left out entirely, no count
        return [{ id: c.id, firstName: c.firstName, ...(a.showAge ? { age: c.age } : {}) }];
      }),
    };
  },

  async directoryGroups(session, campId, query) {
    await delay();
    const viewer = viewerIn(session, campId);
    if (!viewer.membership.roles.includes("resident")) throw forbidden("Groups and committees are listed for residents.");
    const s = store();
    const me = viewer.person.id;
    const statusOf = (type: "group" | "committee", id: string, memberIds: string[]): DirectoryGroup["viewerStatus"] =>
      memberIds.includes(me) ? "member" : (db().groupStatus.get(`${me}:${type}:${id}`) ?? "none");
    const all: DirectoryGroup[] = [
      ...s.committees
        .filter((c) => c.campId === viewer.camp.id)
        .map((c): DirectoryGroup => {
          const member = c.memberIds.includes(me);
          return {
            type: "committee",
            id: c.id,
            name: c.name,
            description: groupDescriptions[c.id],
            visibility: c.visibility === "private" ? "private" : "public",
            ...(c.visibility === "private" && !member ? {} : { memberCount: c.memberIds.length }),
            viewerStatus: statusOf("committee", c.id, c.memberIds),
          };
        }),
      ...s.groups
        .filter((g) => g.campId === viewer.camp.id && (g.privacy !== "invite_only" || g.memberIds.includes(me)))
        .map((g): DirectoryGroup => ({
          type: "group",
          id: g.id,
          name: g.name,
          description: groupDescriptions[g.id],
          category: g.category,
          visibility: g.privacy === "public" ? "public" : "private",
          memberCount: g.memberIds.length,
          viewerStatus: statusOf("group", g.id, g.memberIds),
        })),
    ];
    const q = query.q?.trim().toLowerCase() ?? "";
    const rows = all
      .filter((g) => !query.kind || g.type === query.kind)
      .filter((g) => !query.category || g.category === query.category)
      .filter((g) => !q || g.name.toLowerCase().includes(q) || g.description?.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name));
    const categories = [...new Set(all.flatMap((g) => (g.category ? [g.category] : [])))].sort();
    return { ...paginate(rows, query.page, query.limit), facets: { categories: categories.map((c) => ({ key: c, label: c })) } };
  },

  async directoryInviteTargets(session, campId) {
    await delay();
    return { items: inviteTargetsFor(viewerIn(session, campId)) };
  },

  async directoryInvite(session, campId, personId, input) {
    await delay();
    const viewer = viewerIn(session, campId);
    const p = findListed(viewer, personId);
    if (p.id === viewer.person.id) throw forbidden();
    if (input.note && input.note.length > 300)
      throw validation([{ field: "note", code: "too_long", message: "Keep the note under 300 characters." }]);
    if (p.profile.invitesOff || blockedFor(viewer, p).length)
      throw problem(403, "invites_off", "Not accepting invitations", `${p.name} isn't accepting invitations right now.`);
    const target = inviteTargetsFor(viewer).find((t) => t.type === input.targetType && t.id === input.targetId);
    if (!target) throw forbidden("You can't invite people to that.");
    const s = store();
    const memberIds =
      target.type === "group"
        ? s.groups.find((g) => g.id === target.id)?.memberIds
        : target.type === "committee"
          ? s.committees.find((c) => c.id === target.id)?.memberIds
          : undefined;
    if (memberIds?.includes(p.id)) throw conflict("already_member", `${p.name} is already a member of ${target.name}.`);
    const key = `${p.id}:${target.type}:${target.id}`;
    if (db().groupStatus.get(key) === "invited")
      throw conflict("already_invited", `${p.name} already has an invitation to ${target.name}.`);
    db().groupStatus.set(key, "invited");
    db().sequence += 1;
    return { id: `inv_${db().sequence}`, status: "sent" };
  },

  async requestIntroduction(session, campId, input) {
    await delay();
    const viewer = viewerIn(session, campId);
    const note = (input.note ?? "").trim();
    if (note.length < 10 || note.length > 300)
      throw validation([
        { field: "note", code: "length", message: "Say who you are and why you'd like to connect, in 10 to 300 characters." },
      ]);
    const any = viewer.people.find((x) => x.id === input.toPersonId);
    if (any?.minor) throw problem(403, "minor_restricted", "Not available", "Introductions aren't available for this person.");
    const p = findListed(viewer, input.toPersonId);
    if (p.id === viewer.person.id) throw forbidden();
    if (p.profile.introductions === false || blockedFor(viewer, p).length)
      throw problem(403, "introductions_off", "Not accepting introductions", `${p.name} isn't accepting introductions right now.`);
    const state = introductionState(viewer, p.id);
    if (state.introductionStatus === "pending") throw conflict("duplicate", `You've already asked to be introduced to ${p.name}.`);
    if (state.introductionStatus === "declined")
      throw problem(409, "cooldown", "Conflict", `You can ask again after ${state.introductionRetryAfter}.`, {
        retryAfter: state.introductionRetryAfter,
      } as Partial<Problem>);
    db().sequence += 1;
    const id = `intro_${db().sequence}`;
    db().introductions.set(`${viewer.person.id}:${p.id}`, { id, status: "pending" });
    return { id, status: "pending" };
  },
};
