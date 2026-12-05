import { z } from "zod";

/** "today" and "now" (camp-local "YYYY-MM-DD" and "HH:mm") are read in an effect and passed in. */
export const meetingSchema = (today: string, nowTime: string) =>
  z
    .object({
      title: z.string().trim().min(3, "Enter a meeting title of 3 to 120 characters.").max(120, "Enter a meeting title of 3 to 120 characters."),
      date: z.string().min(1, "Choose today or a later date."),
      startTime: z.string().min(1, "Choose a start time."),
      endTime: z.string().min(1, "End the meeting after it starts."),
      place: z.string().trim().max(120, "Add a place or an online link."),
      onlineUrl: z
        .string()
        .trim()
        .refine((v) => v === "" || /^https:\/\/[^\s/$.?#].[^\s]*$/i.test(v), "Enter a link that starts with https://."),
      agenda: z.array(z.object({ title: z.string().trim().min(2, "Write each item in 2 to 160 characters.").max(160, "Write each item in 2 to 160 characters.") })).max(20, "Add up to 20 agenda items."),
      note: z.string().max(500, "Keep the note under 500 characters."),
    })
    .superRefine((v, ctx) => {
      if (v.date && today && v.date < today) ctx.addIssue({ code: "custom", path: ["date"], message: "Choose today or a later date." });
      if (v.date === today && v.startTime && nowTime && v.startTime <= nowTime)
        ctx.addIssue({ code: "custom", path: ["startTime"], message: "Choose a start time later than now." });
      if (v.startTime && v.endTime && v.endTime <= v.startTime) ctx.addIssue({ code: "custom", path: ["endTime"], message: "End the meeting after it starts." });
      if (!v.place && !v.onlineUrl) ctx.addIssue({ code: "custom", path: ["place"], message: "Add a place or an online link." });
    });
export type MeetingValues = z.input<ReturnType<typeof meetingSchema>>;

export const cancelSchema = z.object({
  reason: z.string().trim().min(3, "Give a reason of 3 to 300 characters.").max(300, "Give a reason of 3 to 300 characters."),
});

export const agendaSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().optional(),
        title: z.string().trim().min(2, "Write each item in 2 to 160 characters.").max(160, "Write each item in 2 to 160 characters."),
        presenterId: z.string(),
        minutes: z.string(),
        notes: z.string().max(500, "Use 500 characters or fewer."),
      }),
    )
    .max(20, "Add up to 20 agenda items."),
});
export type AgendaValues = z.input<typeof agendaSchema>;

export const addendumSchema = z.object({
  body: z.string().trim().min(5, "Write the correction in 5 to 2,000 characters.").max(2000, "Write the correction in 5 to 2,000 characters."),
});

export const actionItemSchema = (meetingDate: string) =>
  z
    .object({
      title: z.string().trim().min(2, "Enter an action item of 2 to 160 characters.").max(160, "Enter an action item of 2 to 160 characters."),
      assigneeId: z.string().min(1, "Choose who will do this."),
      dueDate: z.string(),
    })
    .superRefine((v, ctx) => {
      if (v.dueDate && v.dueDate < meetingDate) ctx.addIssue({ code: "custom", path: ["dueDate"], message: "Choose a date on or after the meeting." });
    });

export const opportunitySchema = (today: string, minNeeded: number) =>
  z
    .object({
      title: z.string().trim().min(3, "Enter a title of 3 to 120 characters.").max(120, "Enter a title of 3 to 120 characters."),
      description: z.string().max(1000, "Use 1,000 characters or fewer."),
      date: z.string().min(1, "Choose today or a later date."),
      startTime: z.string().min(1, "Choose a start time."),
      endTime: z.string().min(1, "End after the start time."),
      place: z.string().trim().min(1, "Add where volunteers should go.").max(120, "Add where volunteers should go."),
      needed: z.string().regex(/^\d+$/, "Enter a number from 1 to 200."),
    })
    .superRefine((v, ctx) => {
      if (v.date && today && v.date < today) ctx.addIssue({ code: "custom", path: ["date"], message: "Choose today or a later date." });
      if (v.startTime && v.endTime && v.endTime <= v.startTime) ctx.addIssue({ code: "custom", path: ["endTime"], message: "End after the start time." });
      const n = Number(v.needed);
      if (/^\d+$/.test(v.needed) && (n < 1 || n > 200)) ctx.addIssue({ code: "custom", path: ["needed"], message: "Enter a number from 1 to 200." });
      else if (/^\d+$/.test(v.needed) && n < minNeeded)
        ctx.addIssue({ code: "custom", path: ["needed"], message: `${minNeeded} people have signed up already. Enter ${minNeeded} or more.` });
    });

export const assignSchema = z.object({ personId: z.string().min(1, "Choose a person to assign.") });

/** Hours in quarter-hour steps, 0.25 to 24. Returns the quarter count, or null when invalid. */
export function toQuarters(hours: string): number | null {
  const n = Number(hours.trim().replace(",", "."));
  if (!Number.isFinite(n) || n < 0.25 || n > 24) return null;
  const q = n * 4;
  return Number.isInteger(Math.round(q * 1000) / 1000) ? Math.round(q) : null;
}

export const folderSchema = z.object({
  name: z.string().trim().min(2, "Enter a folder name of 2 to 80 characters.").max(80, "Enter a folder name of 2 to 80 characters."),
});
