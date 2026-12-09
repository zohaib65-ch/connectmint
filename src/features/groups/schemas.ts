import { z } from "zod";

export const createGroupSchema = z.object({
  name: z.string().trim().min(3, "Name your group, for example 'Saturday runners'.").max(60, "Keep the name under 60 characters."),
  description: z.string().max(500, "Keep the description under 500 characters.").optional(),
  avatarUploadId: z.string().optional(),
  categoryId: z.string().min(1, "Choose a category."),
  visibility: z.enum(["public", "private", "invite_only"], { error: "Choose who can join." }),
  inviteLink: z.boolean(),
  inviteeIds: z.array(z.string()).max(50, "Invite up to 50 people now. You can add more later."),
});
export type CreateGroupValues = z.infer<typeof createGroupSchema>;

export const pollSchema = z
  .object({
    question: z.string().trim().min(1, "Ask a question.").max(200, "Keep the question under 200 characters."),
    options: z.array(z.object({ label: z.string().max(80, "Keep options under 80 characters.") })).max(10, "Add up to 10 options."),
    multiple: z.boolean(),
    anonymous: z.boolean(),
    allowChange: z.boolean(),
    hasDeadline: z.boolean(),
    closesDate: z.string().optional(),
    closesTime: z.string().optional(),
  })
  .refine((v) => v.options.filter((o) => o.label.trim()).length >= 2, { path: ["options"], message: "Add at least two options." })
  .refine(
    (v) => {
      const labels = v.options.map((o) => o.label.trim().toLowerCase()).filter(Boolean);
      return new Set(labels).size === labels.length;
    },
    { path: ["options"], message: "Options must be different." },
  )
  .refine((v) => !v.hasDeadline || (Boolean(v.closesDate) && Boolean(v.closesTime)), { path: ["closesDate"], message: "Choose when the poll closes." });
export type PollValues = z.infer<typeof pollSchema>;

export const eventSchema = z
  .object({
    title: z.string().trim().min(1, "Give the event a title.").max(80, "Keep the title under 80 characters."),
    date: z.string().min(1, "Choose a date."),
    startTime: z.string().min(1, "Choose a start time."),
    endTime: z.string().optional(),
    location: z.string().max(120, "Keep the place under 120 characters.").optional(),
    description: z.string().max(1000, "Keep the details under 1,000 characters.").optional(),
    capacity: z.string().regex(/^\d{0,4}$/, "Enter a whole number.").optional(),
    allowGuests: z.boolean(),
    rsvpBy: z.string().optional(),
  })
  .refine((v) => !v.endTime || v.endTime > v.startTime, { path: ["endTime"], message: "End after the start time." })
  .refine((v) => !v.rsvpBy || v.rsvpBy <= v.date, { path: ["rsvpBy"], message: "Close RSVPs on or before the event date." });
export type EventValues = z.infer<typeof eventSchema>;

export const signupSchema = z.object({
  title: z.string().trim().min(1, "Give the sheet a title.").max(80, "Keep the title under 80 characters."),
  description: z.string().max(500, "Keep the description under 500 characters.").optional(),
  slots: z
    .array(
      z.object({
        label: z.string().trim().min(1, "Name the slot."),
        capacity: z.string().regex(/^[1-9]\d{0,2}$/, "Enter 1 or more."),
      }),
    )
    .min(1, "Add at least one slot.")
    .max(30, "Add up to 30 slots."),
});
export type SignupValues = z.infer<typeof signupSchema>;

export const todoSchema = z.object({
  title: z.string().trim().min(1, "Describe the task.").max(120, "Keep the task under 120 characters."),
  assigneeId: z.string().optional(),
  dueDate: z.string().optional(),
  dueTime: z.string().optional(),
  reminder: z.enum(["none", "due", "hour", "day"]),
});
export type TodoValues = z.infer<typeof todoSchema>;

export const scheduleSchema = z.object({
  body: z.string().trim().min(1, "Write the message.").max(4000, "Messages can be up to 4,000 characters."),
  date: z.string().min(1, "Choose a date."),
  time: z.string().min(1, "Choose a time."),
  announcement: z.boolean(),
});
export type ScheduleValues = z.infer<typeof scheduleSchema>;

export const settingsSchema = z.object({
  name: z.string().trim().min(3, "Name your group, for example 'Saturday runners'.").max(60, "Keep the name under 60 characters."),
  description: z.string().max(500, "Keep the description under 500 characters."),
  categoryId: z.string().min(1, "Choose a category."),
  visibility: z.enum(["public", "private", "invite_only"]),
});
export type SettingsValues = z.infer<typeof settingsSchema>;
