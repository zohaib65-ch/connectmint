import { z } from "zod";

const slot = z.object({ weekdays: z.array(z.string()), window: z.string() });

/** Shared by MNT-02 and the Edit details dialog: access time rules (screens.md MNT-02 field table). */
function refineAccess(v: { anyTime: boolean; slots: { weekdays: string[]; window: string }[] }, ctx: z.RefinementCtx) {
  if (v.anyTime) return;
  if (v.slots.length === 0) {
    ctx.addIssue({ code: "custom", path: ["slots"], message: "Add at least one time the crew can visit, or turn on Any time." });
    return;
  }
  const seen = new Set<string>();
  v.slots.forEach((s, i) => {
    if (!s.weekdays.length)
      ctx.addIssue({ code: "custom", path: ["slots", i, "weekdays"], message: "Pick at least one day for this time window." });
    if (!s.window) ctx.addIssue({ code: "custom", path: ["slots", i, "window"], message: "Choose a time window." });
    if (s.weekdays.some((d) => seen.has(`${d}:${s.window}`)))
      ctx.addIssue({ code: "custom", path: ["slots", i, "window"], message: "This day and time window is already listed." });
    s.weekdays.forEach((d) => seen.add(`${d}:${s.window}`));
  });
}

export const newRequestSchema = (isStaff: boolean) =>
  z
    .object({
      householdId: z.string(),
      categoryId: z.string().min(1, "Choose a category so the right crew sees it."),
      description: z
        .string()
        .trim()
        .min(10, "Describe the problem in at least 10 characters.")
        .max(2000, "Keep the description under 2000 characters."),
      locationType: z.string().min(1, "Choose where the problem is."),
      areaId: z.string(),
      locationDetails: z.string().max(120, "Keep location details under 120 characters."),
      urgency: z.string().min(1, "Choose how urgent this is."),
      photos: z.array(z.object({ status: z.string(), uploadId: z.string().optional() }).passthrough()).max(6, "Add up to 6 photos."),
      anyTime: z.boolean(),
      slots: z.array(slot).max(7),
      someoneHome: z.boolean(),
      accessNotes: z.string().max(500, "Keep access notes under 500 characters."),
    })
    .superRefine((v, ctx) => {
      if (isStaff && !v.householdId)
        ctx.addIssue({ code: "custom", path: ["householdId"], message: "Choose the household this request is for." });
      if (v.locationType === "common" && !v.areaId)
        ctx.addIssue({ code: "custom", path: ["areaId"], message: "Choose the common area, for example Pool or Gate 2." });
      refineAccess(v, ctx);
    });

export type NewRequestValues = z.input<ReturnType<typeof newRequestSchema>>;

export const editDetailsSchema = z
  .object({
    description: z
      .string()
      .trim()
      .min(10, "Describe the problem in at least 10 characters.")
      .max(2000, "Keep the description under 2000 characters."),
    locationDetails: z.string().max(120, "Keep location details under 120 characters."),
    anyTime: z.boolean(),
    slots: z.array(slot).max(7),
    someoneHome: z.boolean(),
    accessNotes: z.string().max(500, "Keep access notes under 500 characters."),
  })
  .superRefine(refineAccess);
export type EditDetailsValues = z.input<typeof editDetailsSchema>;

export const statusSchema = z
  .object({
    to: z.string().min(1, "Choose the new status."),
    note: z.string().max(1000, "Keep the note under 1000 characters."),
    photos: z.array(z.object({ status: z.string(), uploadId: z.string().optional() }).passthrough()).max(6, "Add up to 6 photos."),
  })
  .superRefine((v, ctx) => {
    if ((v.to === "awaiting_parts_or_access" || v.to === "completed") && !v.note.trim())
      ctx.addIssue({ code: "custom", path: ["note"], message: "Add a note so the resident knows what's happening." });
  });
export type StatusValues = z.input<typeof statusSchema>;

export const reopenSchema = (who: "household" | "coordinator") =>
  z.object({
    reason: z
      .string()
      .trim()
      .min(10, who === "household" ? "Tell the team what still isn't working." : "Say why the request is being reopened.")
      .max(500, "Keep the reason under 500 characters."),
  });

export const escalateSchema = z.object({
  reason: z.string().trim().min(10, "Say why this needs escalating.").max(500, "Keep the reason under 500 characters."),
});

export const assignSchema = z.object({
  assigneeId: z.string().min(1, "Choose a crew member."),
  note: z.string().max(500, "Keep the note under 500 characters."),
});

export const prioritySchema = z.object({ priority: z.string().min(1, "Choose a priority.") });

export const scheduleSchema = (today: string) =>
  z
    .object({
      date: z.string().min(1, "Choose today or a later date."),
      start: z.string().min(1, "Choose a start time."),
      end: z.string().min(1, "Choose an end time."),
    })
    .superRefine((v, ctx) => {
      if (v.date && v.date < today) ctx.addIssue({ code: "custom", path: ["date"], message: "Choose today or a later date." });
      if (v.start && v.end && v.end <= v.start)
        ctx.addIssue({ code: "custom", path: ["end"], message: "The visit must end after it starts." });
    });

export const ruleSchema = (isDefault: boolean) =>
  z
    .object({
      name: z.string().trim().min(2, "Name the rule, for example Pool and gym.").max(60, "Name the rule, for example Pool and gym."),
      categoryIds: z.array(z.string()),
      locations: z.array(z.string()),
      urgencies: z.array(z.string()),
      recipients: z.array(z.string()).min(1, "Add at least one verified recipient or shared inbox."),
      escalationRecipientIds: z.array(z.string()),
      emailTypes: z.array(z.string()).min(1, "Choose at least one kind of email to send."),
    })
    .superRefine((v, ctx) => {
      if (!isDefault && !v.categoryIds.length && !v.locations.length && !v.urgencies.length)
        ctx.addIssue({
          code: "custom",
          path: ["conditions"],
          message: "Add at least one condition. Only the default rule matches everything.",
        });
    });
export type RuleValues = z.input<ReturnType<typeof ruleSchema>>;

const email = z
  .string()
  .trim()
  .max(254, "Enter a valid email address, like name@example.com.")
  .email("Enter a valid email address, like name@example.com.");

export const recipientSchema = z.object({
  name: z.string().trim().min(2, "Enter the recipient's name.").max(80, "Enter the recipient's name."),
  email,
});
export const inboxSchema = z.object({
  label: z.string().trim().min(2, "Name the inbox, for example Maintenance desk.").max(60, "Name the inbox, for example Maintenance desk."),
  email,
  useAsReplyTo: z.boolean(),
});
