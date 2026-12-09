import "server-only";
import { api, ApiError } from "@/lib/api";
import type { InboxQuery } from "@/lib/api/domains/messaging/types";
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

/** MSG-01: GET /camps/{campId}/inbox. */
export async function getInbox(campId: string, query: InboxQuery) {
  const session = await getSession();
  return result(() => api.inbox(session, campId, query));
}

/** MSG-02: the conversation and its latest (or `around`) messages. */
export async function getConversation(campId: string, conversationId: string, around?: string) {
  const session = await getSession();
  return result(async () => {
    const [conversation, page] = await Promise.all([
      api.conversation(session, campId, conversationId),
      api.conversationMessages(session, campId, conversationId, { around, limit: 50 }),
    ]);
    return { conversation, page };
  });
}

/** MSG-03: recipients for `?to=` prefill. */
export async function getRecipient(campId: string, personId: string) {
  const session = await getSession();
  return result(async () => {
    const all = await api.recipients(session, campId, "");
    return all.items.find((r) => r.id === personId) ?? null;
  });
}

/** MSG-04: channels and the latest announcements. */
export async function getChannels(campId: string) {
  const session = await getSession();
  return result(async () => {
    const [channels, announcements] = await Promise.all([api.channels(session, campId), api.announcements(session, campId, 5)]);
    return { channels, announcements: announcements.items };
  });
}

/** Options for the channel audience pickers (committees and households). Empty lists when not loadable. */
export async function getAudienceOptions(campId: string) {
  const session = await getSession();
  const [committees, households] = await Promise.all([
    api.committees(session, campId, {}).catch(() => ({ items: [] as { id: string; name: string }[] })),
    api.directoryHouseholds(session, campId, { limit: 200 }).catch(() => ({ items: [] as { id: string; houseNumber: string }[] })),
  ]);
  return {
    committees: committees.items.map((c) => ({ value: c.id, label: c.name })),
    households: households.items.map((h) => ({ value: h.id, label: `House ${h.houseNumber}` })),
  };
}
