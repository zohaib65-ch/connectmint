import "server-only";
import { api, ApiError } from "@/lib/api";
import type { GroupListQuery } from "@/lib/api/domains/groups/types";
import type { Result } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

async function result<T>(load: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await load() };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

/** GRP-01: one tab of the groups home plus the categories for the filter chips. */
export async function getGroupsHome(campId: string, query: GroupListQuery) {
  const session = await getSession();
  return result(async () => {
    const [list, categories] = await Promise.all([api.groups(session, campId, query), api.groupCategories(session, campId)]);
    return { list, categories: categories.items };
  });
}

/** GRP-02: categories for the create form. */
export async function getGroupCategories(campId: string) {
  const session = await getSession();
  return result(async () => (await api.groupCategories(session, campId)).items);
}

/** Group header data for every group tab. */
export async function getGroup(campId: string, groupId: string) {
  const session = await getSession();
  return result(() => api.group(session, campId, groupId));
}

/** GRP-03: the chat page (or the public preview for non-members). */
export async function getGroupChat(campId: string, groupId: string, around?: string) {
  const session = await getSession();
  return result(async () => {
    const group = await api.group(session, campId, groupId);
    if (group.joinState !== "member") {
      const preview = group.visibility === "public" ? await api.groupPreview(session, campId, groupId) : null;
      return { group, page: null, preview: preview?.messages ?? [], members: [], stickers: [] };
    }
    const [page, members, stickers] = await Promise.all([
      api.groupMessages(session, campId, groupId, { around }),
      api.groupMembers(session, campId, groupId, {}),
      api.stickers(session, campId),
    ]);
    return { group, page, preview: [], members: members.items, stickers: stickers.items };
  });
}

/** GRP-04: events, sign-ups, to-dos, lists and members (for assignees). */
export async function getGroupPlan(campId: string, groupId: string) {
  const session = await getSession();
  return result(async () => {
    const group = await api.group(session, campId, groupId);
    const [events, signups, todos, lists, members] = await Promise.all([
      api.groupEvents(session, campId, groupId),
      api.signups(session, campId, groupId),
      api.todos(session, campId, groupId),
      api.lists(session, campId, groupId),
      api.groupMembers(session, campId, groupId, {}),
    ]);
    return { group, events: events.items, signups: signups.items, todos: todos.items, lists: lists.items, members: members.items };
  });
}

/** GRP-05: media, files or links. */
export async function getGroupMedia(campId: string, groupId: string, kind: "media" | "files" | "links") {
  const session = await getSession();
  return result(async () => {
    const group = await api.group(session, campId, groupId);
    const media = await api.groupMedia(session, campId, groupId, kind);
    return { group, items: media.items };
  });
}

/** GRP-06: settings. Moderator-only sections load only for moderators; failures there show inline. */
export async function getGroupSettings(campId: string, groupId: string) {
  const session = await getSession();
  return result(async () => {
    const [group, categories] = await Promise.all([api.group(session, campId, groupId), api.groupCategories(session, campId)]);
    const members = await api.groupMembers(session, campId, groupId, {});
    const staff = group.canModerate;
    const [requests, invite, reports] = await Promise.all([
      staff ? api.joinRequests(session, campId, groupId).then((r) => r.items) : Promise.resolve(null),
      staff || group.canSeeInvite ? api.inviteLink(session, campId, groupId).catch(() => null) : Promise.resolve(null),
      staff ? api.groupReports(session, campId, groupId).then((r) => r.items) : Promise.resolve(null),
    ]);
    return { group, categories: categories.items, members: members.items, requests, invite, reports };
  });
}

/** GRP-07: invite link landing. */
export async function getInvitePreview(campId: string, code: string) {
  const session = await getSession();
  return result(() => api.invitePreview(session, campId, code));
}
