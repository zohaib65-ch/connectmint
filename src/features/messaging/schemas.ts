import { z } from "zod";

const attachment = z.object({
  uploadId: z.string().min(1),
  name: z.string().min(1).max(200),
  contentType: z.string().min(1).max(120),
  size: z.number().int().nonnegative(),
  durationSeconds: z.number().optional(),
});

export const sendSchema = z.object({
  body: z.string().max(4000, "Messages can be up to 4,000 characters."),
  replyToId: z.string().optional(),
  attachments: z.array(attachment).max(10, "Attach up to 10 files.").optional(),
  mentions: z.array(z.string()).optional(),
  announcement: z.enum(["normal", "urgent"]).optional(),
  stickerId: z.string().optional(),
});

export const newMessageSchema = z
  .object({
    to: z.array(z.string()).min(1, "Add at least one person.").max(49, "Group conversations can have up to 50 people, including you."),
    title: z.string().max(80, "Keep the name under 80 characters.").optional(),
    body: z.string().max(4000, "Messages can be up to 4,000 characters."),
    attachments: z.array(attachment).max(10, "Attach up to 10 files.").optional(),
  })
  .refine((v) => v.body.trim().length > 0 || (v.attachments?.length ?? 0) > 0, { path: ["body"], message: "Write a message or attach a file." });

export type NewMessageValues = z.infer<typeof newMessageSchema>;

export const channelSchema = z
  .object({
    name: z.string().trim().min(3, "Name the channel.").max(60, "Name the channel."),
    description: z.string().max(280, "Keep the description under 280 characters.").optional(),
    audience: z.enum(["all", "residents", "committee", "households", "role"], { error: "Choose who the channel is for." }),
    committeeId: z.string().optional(),
    householdIds: z.array(z.string()).optional(),
    role: z.string().optional(),
    posting: z.enum(["managers", "all"], { error: "Choose who can post." }),
    required: z.boolean(),
  })
  .refine((v) => v.audience !== "households" || (v.householdIds?.length ?? 0) > 0, { path: ["householdIds"], message: "Choose at least one household." })
  .refine((v) => v.audience !== "committee" || Boolean(v.committeeId), { path: ["committeeId"], message: "Choose who the channel is for." })
  .refine((v) => v.audience !== "role" || Boolean(v.role), { path: ["role"], message: "Choose who the channel is for." });

export type ChannelValues = z.infer<typeof channelSchema>;

export const renameSchema = z.object({ title: z.string().max(80, "Keep the title under 80 characters.") });

export const reportSchema = z
  .object({
    category: z.enum(["spam", "harassment", "inappropriate", "safety", "other"], { error: "Choose what's wrong." }),
    details: z.string().max(2000, "Tell us what happened so we can act on it."),
    includeContext: z.boolean(),
  })
  .refine((v) => !(v.category === "other" || v.category === "safety") || v.details.trim().length > 0, {
    path: ["details"],
    message: "Tell us what happened so we can act on it.",
  });

export type ReportFormValues = z.infer<typeof reportSchema>;
