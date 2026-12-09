import "server-only";
import { api, ApiError } from "@/lib/api";
import type { AgentSlug } from "@/lib/api/domains/ai/types";
import type { Result } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

// Server Component loaders for AI-01 and AI-02. Each returns a Result so pages render PlanGate (423),
// PermissionDenied (403 role, 404 another person's conversation) or ErrorState from the problem.

async function result<T>(load: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await load() };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

/** AI-01: the agents this user may use, the latest conversations and (admins) the allowance. */
export async function getAssistantHome(campId: string) {
  const s = await getSession();
  return result(async () => {
    const [agents, recent] = await Promise.all([api.aiAgents(s, campId), api.aiConversations(s, campId, { limit: 5 })]);
    return { agents: agents.items, usage: agents.usage ?? null, recent: recent.items };
  });
}

/** AI-02: the agent, its conversation history and (with ?c=) the open conversation's messages. */
export async function getAgentChat(campId: string, agent: AgentSlug, conversationId: string | null) {
  const s = await getSession();
  return result(async () => {
    const [meta, history] = await Promise.all([api.aiAgent(s, campId, agent), api.aiConversations(s, campId, { agent })]);
    if (!conversationId) return { agent: meta, history: history.items, messages: [], nextCursor: null, conversation: null };
    const conversation = history.items.find((c) => c.id === conversationId);
    if (!conversation)
      throw new ApiError({ status: 404, code: "not_found", title: "Not found", detail: "This conversation doesn't exist or isn't yours." });
    const page = await api.aiMessages(s, campId, conversationId);
    return { agent: meta, history: history.items, messages: page.items, nextCursor: page.nextCursor, conversation };
  });
}
