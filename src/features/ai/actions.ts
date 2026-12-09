"use server";

// Thin callers of the Connect AI service layer (AI-02, ADM-17). Each validates its input with zod, calls `api` and
// returns the data or the problem. Sending and confirming carry the island's Idempotency-Key.

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import { agentSlugs } from "@/lib/api/domains/ai/types";
import type { Problem } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; problem: Problem };

const id = z.string().min(1).max(120);
const key = z.string().min(8).max(80);
const camp = z.object({ campId: id });
const agent = z.enum(agentSlugs as [string, ...string[]]);

async function run<S extends z.ZodType, T>(
  schema: S,
  input: unknown,
  fn: (d: z.infer<S>, s: Awaited<ReturnType<typeof getSession>>) => Promise<T>,
): Promise<ActionResult<T>> {
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      problem: {
        status: 422,
        code: "validation_failed",
        title: "Check the highlighted fields",
        errors: parsed.error.issues.map((i) => ({ field: String(i.path[0] ?? ""), code: i.code, message: i.message })),
      },
    };
  try {
    return { ok: true, data: await fn(parsed.data, await getSession()) };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

const text = z.string().trim().min(1, "Type a question first.").max(4000, "Keep your message under 4,000 characters.");

/** Creates the conversation on the first message, then sends it. The answer is read with `readStreamAction`. */
export const sendMessageAction = async (input: unknown) =>
  run(camp.extend({ conversationId: id.optional(), agent, text, key }), input, async (d, s) => {
    const conversationId = d.conversationId ?? (await api.aiCreateConversation(s, d.campId, d.agent as (typeof agentSlugs)[number])).id;
    return api.aiSendMessage(s, d.campId, conversationId, d.text, d.key);
  });

export const readStreamAction = async (input: unknown) =>
  run(camp.extend({ conversationId: id, messageId: id, cursor: z.number().int().min(0) }), input, (d, s) =>
    api.aiStream(s, d.campId, d.conversationId, d.messageId, d.cursor),
  );

export const cancelAction = async (input: unknown) =>
  run(camp.extend({ conversationId: id }), input, (d, s) => api.aiCancel(s, d.campId, d.conversationId));

export const loadEarlierAction = async (input: unknown) =>
  run(camp.extend({ conversationId: id, cursor: z.string().max(20) }), input, (d, s) =>
    api.aiMessages(s, d.campId, d.conversationId, d.cursor),
  );

export const deleteConversationAction = async (input: unknown) =>
  run(camp.extend({ conversationId: id }), input, async (d, s) => {
    await api.aiDeleteConversation(s, d.campId, d.conversationId);
    revalidatePath("/c/[camp]/assistant", "layout");
  });

export const confirmAiAction = async (input: unknown) =>
  run(camp.extend({ actionId: id, key }), input, (d, s) => api.aiConfirmAction(s, d.campId, d.actionId, d.key));

export const declineAiAction = async (input: unknown) =>
  run(camp.extend({ actionId: id }), input, (d, s) => api.aiDeclineAction(s, d.campId, d.actionId));

// ---- Meeting transcription (Committee Secretary) ----

export const transcriptionMeetingsAction = async (input: unknown) => run(camp, input, (d, s) => api.aiTranscriptionMeetings(s, d.campId));

export const consentsAction = async (input: unknown) =>
  run(camp.extend({ meetingId: id }), input, (d, s) => api.aiConsents(s, d.campId, d.meetingId));

export const recordConsentAction = async (input: unknown) =>
  run(
    camp.extend({ meetingId: id, everyoneAgreed: z.literal(true, { error: "Confirm that everyone agreed before you record or upload." }) }),
    input,
    (d, s) => api.aiRecordConsent(s, d.campId, d.meetingId),
  );

export const startTranscriptionAction = async (input: unknown) =>
  run(camp.extend({ meetingId: id, uploadId: id, consentId: id, conversationId: id.optional(), key }), input, async (d, s) => {
    const conversationId = d.conversationId ?? (await api.aiCreateConversation(s, d.campId, "committee-secretary")).id;
    return api.aiStartTranscription(s, d.campId, { meetingId: d.meetingId, uploadId: d.uploadId, consentId: d.consentId, conversationId });
  });

export const transcriptionAction = async (input: unknown) =>
  run(camp.extend({ transcriptionId: id }), input, (d, s) => api.aiTranscription(s, d.campId, d.transcriptionId));
