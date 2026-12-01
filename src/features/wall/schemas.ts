// Wall form rules (docs/screens.md WAL-01, WAL-02, WAL-03). Shared by the client forms and the Server Actions.

import { z } from "zod";

export const POST_MAX = 5000;
export const COMMENT_MAX = 2000;
export const MAX_ATTACHMENTS = 10;

export const pollSchema = z
  .object({
    question: z.string().trim().min(1, "Ask a question for your poll.").max(300, "Keep the question under 300 characters."),
    options: z
      .array(z.object({ value: z.string().trim().max(100, "Keep each option under 100 characters.") }))
      .max(10, "Add up to 10 options."),
    multiple: z.boolean(),
    anonymous: z.boolean(),
    closesDate: z.string().optional(),
    closesTime: z.string().optional(),
  })
  .superRefine((v, ctx) => {
    const filled = v.options.map((o) => o.value.trim()).filter(Boolean);
    if (filled.length < 2) ctx.addIssue({ code: "custom", path: ["options"], message: "Add at least two options." });
    else if (new Set(filled.map((o) => o.toLowerCase())).size !== filled.length)
      ctx.addIssue({ code: "custom", path: ["options"], message: "Each option must be different." });
  });

export const composerSchema = z
  .object({
    kind: z.enum(["post", "question", "poll", "announcement"]),
    body: z.string().max(POST_MAX, "Keep posts under 5,000 characters."),
    poll: pollSchema.optional(),
    attachmentCount: z.number(),
  })
  .superRefine((v, ctx) => {
    if (v.kind !== "poll" && !v.body.trim() && v.attachmentCount === 0)
      ctx.addIssue({ code: "custom", path: ["body"], message: "Write something or add a photo before posting." });
  });

export const createPostInput = z.object({
  campId: z.string().min(1).max(64),
  idempotencyKey: z.string().min(8).max(64),
  kind: z.enum(["post", "question", "poll", "announcement"]),
  body: z.string().max(POST_MAX).optional(),
  mentions: z.array(z.string().max(64)).max(50).optional(),
  attachmentUploadIds: z.array(z.string().max(64)).max(MAX_ATTACHMENTS).optional(),
  poll: z
    .object({
      question: z.string().max(300),
      options: z.array(z.string().max(100)).max(10),
      multiple: z.boolean(),
      anonymous: z.boolean(),
      closesAt: z.string().max(40).optional(),
    })
    .optional(),
  eventId: z.string().max(64).optional(),
});

export const commentSchema = z.object({
  body: z.string().max(COMMENT_MAX, "Keep comments under 2,000 characters."),
});

export const decisionSchema = z.object({
  action: z.enum(["keep", "remove", "escalate"], { error: "Choose what to do with this content." }),
  reason: z.string().trim().min(5, "Give a reason of at least 5 characters.").max(500, "Keep the reason under 500 characters."),
  notifyAuthor: z.boolean(),
});

export const reopenSchema = z.object({
  reason: z.string().trim().min(5, "Give a reason of at least 5 characters.").max(500, "Keep the reason under 500 characters."),
});

/** The ids of picked people whose "@Name" is still in the text. */
export function mentionsIn(text: string, picked: { id: string; name: string }[]): string[] {
  return [...new Set(picked.filter((p) => text.includes(`@${p.name}`)).map((p) => p.id))];
}
