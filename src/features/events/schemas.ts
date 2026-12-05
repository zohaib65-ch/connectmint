import { z } from "zod";

// EVT-02 / EVT-04 builder. "Save draft" needs only a title; "Submit for review" and "Publish now" need the full set.

const role = z.object({ id: z.string().optional(), name: z.string(), places: z.string() });

export const builderShape = z.object({
  title: z.string(),
  description: z.string(),
  hostedBy: z.string(),
  coHosts: z.array(z.string()),
  audience: z.string(),
  startDate: z.string(),
  startTime: z.string(),
  endDate: z.string(),
  endTime: z.string(),
  venueType: z.string(),
  facilityId: z.string(),
  location: z.string(),
  registrationRequired: z.boolean(),
  capacity: z.string(),
  waitlistEnabled: z.boolean(),
  closesDate: z.string(),
  closesTime: z.string(),
  consentRequired: z.boolean(),
  consentText: z.string(),
  budget: z.number(),
  budgetPurpose: z.string(),
  volunteerRoles: z.array(role),
});

export type BuilderValues = z.infer<typeof builderShape>;

const titleRule = (v: BuilderValues, ctx: z.RefinementCtx) => {
  const t = v.title.trim();
  if (t.length < 3 || t.length > 120) ctx.addIssue({ code: "custom", path: ["title"], message: "Enter an event title of 3 to 120 characters." });
};

const commonRules = (v: BuilderValues, ctx: z.RefinementCtx) => {
  if (v.description.length > 5000) ctx.addIssue({ code: "custom", path: ["description"], message: "Keep the description under 5,000 characters." });
  if (v.budget < 0 || !Number.isInteger(v.budget)) ctx.addIssue({ code: "custom", path: ["budget"], message: "Enter a budget of 0 or more." });
  if (v.budgetPurpose.length > 500) ctx.addIssue({ code: "custom", path: ["budgetPurpose"], message: "Say what the budget pays for." });
  const names = new Set<string>();
  if (v.volunteerRoles.length > 20) ctx.addIssue({ code: "custom", path: ["volunteerRoles"], message: "Add up to 20 roles." });
  v.volunteerRoles.forEach((r, i) => {
    const n = r.name.trim();
    if (n.length < 2 || n.length > 60) ctx.addIssue({ code: "custom", path: ["volunteerRoles", i, "name"], message: "Name each volunteer role (2 to 60 characters)." });
    else if (names.has(n.toLowerCase())) ctx.addIssue({ code: "custom", path: ["volunteerRoles", i, "name"], message: "Each role needs a different name." });
    names.add(n.toLowerCase());
    const p = Number(r.places);
    if (!/^\d+$/.test(r.places) || p < 1 || p > 100) ctx.addIssue({ code: "custom", path: ["volunteerRoles", i, "places"], message: "Enter between 1 and 100 places." });
  });
};

export const draftSchema = builderShape.superRefine((v, ctx) => {
  titleRule(v, ctx);
  commonRules(v, ctx);
});

/** `today` is the camp-local date, read from the clock in the event handler (never during render). */
export const submitSchema = (today: string) =>
  builderShape.superRefine((v, ctx) => {
    titleRule(v, ctx);
    commonRules(v, ctx);
    const add = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (!v.description.trim()) add("description", "Add a description so residents know what to expect.");
    if (!v.hostedBy) add("hostedBy", "Choose who is hosting this event.");
    if (!v.audience) add("audience", "Choose who can see this event.");
    if (!v.startDate || v.startDate < today) add("startDate", "Pick a start date from today onwards.");
    if (!v.startTime) add("startTime", "Pick a start time.");
    if (!v.endDate || (v.startDate && v.endDate < v.startDate)) add("endDate", "End date must be on or after the start date.");
    if (!v.endTime) add("endTime", "End time must be after the start time.");
    else if (v.startDate && v.endDate && v.startTime && `${v.endDate}T${v.endTime}` <= `${v.startDate}T${v.startTime}`)
      add("endTime", "End time must be after the start time.");
    if (!v.venueType) add("venueType", "Choose where the event takes place.");
    if (v.venueType === "facility" && !v.facilityId) add("facilityId", "Choose a facility.");
    if (v.venueType === "other" && (v.location.trim().length < 2 || v.location.length > 200)) add("location", "Enter where the event takes place.");
    if (v.registrationRequired) {
      const c = Number(v.capacity);
      if (!/^\d+$/.test(v.capacity) || c < 1 || c > 10000) add("capacity", "Enter a capacity between 1 and 10,000 people.");
    }
    if (v.closesDate || v.closesTime) {
      if (!v.closesDate || !v.closesTime || `${v.closesDate}T${v.closesTime}` >= `${v.startDate}T${v.startTime}`)
        add("closesDate", "Registration must close before the event starts.");
    }
    if (v.consentRequired && (v.consentText.trim().length < 20 || v.consentText.length > 2000))
      add("consentText", "Write the consent statement registrants will accept (20 to 2,000 characters).");
    if (v.budget > 0 && !v.budgetPurpose.trim()) add("budgetPurpose", "Say what the budget pays for.");
  });

export const reviewCommentSchema = (required: boolean) =>
  z
    .string()
    .max(2000, "Keep the comment under 2,000 characters.")
    .refine((s) => !required || s.trim().length > 0, "Explain what needs to change so the owner can fix it.");
