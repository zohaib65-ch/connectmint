import { z } from "zod";
import { committeeTypes } from "@/lib/api/domains/committees/types";

const uploaded = z.object({
  id: z.string(),
  name: z.string(),
  size: z.number(),
  type: z.string(),
  status: z.enum(["uploading", "done", "failed"]),
  progress: z.number(),
  uploadId: z.string().optional(),
  url: z.string().optional(),
  error: z.string().optional(),
});

/** COM-02 and COM-04 (screens.md field tables). `mode` adds the Status fieldset on edit. */
export const committeeSchema = z
  .object({
    mode: z.enum(["create", "edit"]),
    originalStatus: z.string(),
    name: z.string().trim().min(2, "Enter a committee name.").max(80, "Use 80 characters or fewer."),
    type: z.string().refine((v) => (committeeTypes as readonly string[]).includes(v), "Choose a committee type."),
    description: z
      .string()
      .trim()
      .min(10, "Describe what the committee does in at least 10 characters.")
      .max(1000, "Use 1,000 characters or fewer."),
    iconKind: z.enum(["icon", "logo"]),
    iconKey: z.string(),
    existingLogoUrl: z.string(),
    logo: z.array(uploaded),
    visibility: z.string().refine((v) => ["public", "private"].includes(v), "Choose who can see and join."),
    parentCommitteeId: z.string(),
    chairId: z.string().min(1, "Choose a chair."),
    coChairId: z.string(),
    secretaryId: z.string(),
    treasurerId: z.string(),
    initialMemberIds: z.array(z.string()).max(100, "Add up to 100 members now. You can invite more later."),
    goals: z.array(z.object({ value: z.string() })).max(10, "Add up to 10 goals."),
    recurrence: z.enum(["none", "weekly", "biweekly", "monthly_weekday", "monthly_date"]),
    weekday: z.string(),
    dayOfMonth: z.string(),
    startTime: z.string(),
    durationMinutes: z.string(),
    place: z.string().max(120, "Use 120 characters or fewer."),
    budget: z.number().int().nullable(),
    status: z.enum(["active", "paused", "archived"]),
    statusReason: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.iconKind === "icon" && !v.iconKey) ctx.addIssue({ code: "custom", path: ["iconKey"], message: "Choose an icon." });
    if (v.iconKind === "logo" && !v.existingLogoUrl && !v.logo.some((f) => f.status === "done"))
      ctx.addIssue({ code: "custom", path: ["logo"], message: "Upload a PNG, JPG or WebP logo." });
    if (v.coChairId && (v.coChairId === v.chairId || v.coChairId === v.treasurerId))
      ctx.addIssue({ code: "custom", path: ["coChairId"], message: "The co-chair must be a different person from the chair and treasurer." });
    if (v.treasurerId && (v.treasurerId === v.chairId || v.treasurerId === v.coChairId))
      ctx.addIssue({ code: "custom", path: ["treasurerId"], message: "The treasurer must be a different person from the chair and co-chair." });
    if (v.secretaryId && [v.chairId, v.coChairId, v.treasurerId].includes(v.secretaryId))
      ctx.addIssue({ code: "custom", path: ["secretaryId"], message: "The secretary must be a different person from the other officers." });
    v.goals.forEach((g, i) => {
      const len = g.value.trim().length;
      if (len < 3 || len > 160) ctx.addIssue({ code: "custom", path: ["goals", i, "value"], message: "Write each goal in 3 to 160 characters." });
    });
    if (v.recurrence !== "none") {
      if (!v.startTime) ctx.addIssue({ code: "custom", path: ["startTime"], message: "Choose a meeting time." });
      if (!v.durationMinutes) ctx.addIssue({ code: "custom", path: ["durationMinutes"], message: "Choose how long meetings last." });
    }
    if (v.budget !== null && v.budget < 0) ctx.addIssue({ code: "custom", path: ["budget"], message: "Enter an amount of 0 or more." });
    if (v.mode === "edit" && v.status !== v.originalStatus) {
      const len = v.statusReason.trim().length;
      if (len < 5 || len > 300) ctx.addIssue({ code: "custom", path: ["statusReason"], message: "Tell members why the status is changing." });
    }
  });

export type CommitteeValues = z.infer<typeof committeeSchema>;

export const projectSchema = (today: string) =>
  z.object({
    title: z.string().trim().min(3, "Enter a project title of 3 to 120 characters.").max(120, "Enter a project title of 3 to 120 characters."),
    description: z.string().max(2000, "Use 2,000 characters or fewer."),
    priority: z.string().refine((v) => ["low", "medium", "high"].includes(v), "Choose a priority."),
    ownerIds: z.array(z.string()).min(1, "Choose at least one owner.").max(5, "Choose up to 5 owners."),
    deadline: z.string().refine((d) => !d || d >= today, "Choose today or a later date."),
    dependsOnIds: z.array(z.string()).max(10, "Choose up to 10 projects."),
  });

export type ProjectValues = z.infer<ReturnType<typeof projectSchema>>;

export const taskSchema = (deadline?: string, deadlineLabel?: string) =>
  z.object({
    title: z.string().trim().min(2, "Enter a task of 2 to 160 characters.").max(160, "Enter a task of 2 to 160 characters."),
    assigneeId: z.string(),
    dueDate: z.string().refine((d) => !d || !deadline || d <= deadline, `Pick a date on or before the project deadline, ${deadlineLabel ?? deadline}.`),
  });

export type TaskValues = z.infer<ReturnType<typeof taskSchema>>;
