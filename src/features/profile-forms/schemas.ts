import { z } from "zod";
import { MAX_INTERESTS } from "@/lib/api/domains/interests/types";

// The one copy of the privacy (ACC-02 / ONB-02), interests (ACC-03 / ONB-03) and correction (ACC-05 / ONB-01)
// schemas. Client forms and both features' Server Actions parse with these.

export const privacySchema = z.object({
  directory: z.enum(["listed", "hidden"], { error: "Choose whether you're listed." }),
  fields: z.object({
    photo: z.boolean(),
    houseNumber: z.boolean(),
    phone: z.boolean(),
    email: z.boolean(),
    bio: z.boolean(),
    interests: z.boolean(),
    householdNames: z.boolean(),
  }),
  messageAudience: z.enum(["everyone", "groups", "admins"], { error: "Choose who can message you." }),
  children: z.array(z.object({ childId: z.string(), showName: z.boolean(), showAge: z.boolean() })),
});
export type PrivacyValues = z.infer<typeof privacySchema>;

export const interestsSchema = z.object({
  interests: z.array(z.string()).max(MAX_INTERESTS, `Choose up to ${MAX_INTERESTS} interests.`),
});
export type InterestsValues = z.infer<typeof interestsSchema>;

export const correctionFields = [
  "house_number",
  "adult_name",
  "phone",
  "membership_status",
  "add_member",
  "remove_member",
  "other",
] as const;
export const needsMember = (f: string) => f === "adult_name" || f === "phone" || f === "remove_member";
export const needsValue = (f: string) => f !== "remove_member" && f !== "other" && f !== "";

export const correctionSchema = z
  .object({
    field: z.union([z.enum(correctionFields), z.literal("")]),
    memberId: z.string(),
    requestedValue: z.string().trim().max(120, "Use 120 characters or fewer."),
    note: z.string().trim(),
  })
  .superRefine((v, ctx) => {
    if (!v.field) ctx.addIssue({ code: "custom", path: ["field"], message: "Choose what needs fixing." });
    if (needsMember(v.field) && !v.memberId) ctx.addIssue({ code: "custom", path: ["memberId"], message: "Choose who this is about." });
    if (needsValue(v.field) && !v.requestedValue)
      ctx.addIssue({ code: "custom", path: ["requestedValue"], message: "Enter the correct value." });
    const noteBad = (v.field === "other" && !v.note) || (v.note !== "" && (v.note.length < 5 || v.note.length > 500));
    if (noteBad) ctx.addIssue({ code: "custom", path: ["note"], message: "Tell your camp admin what's wrong in at least 5 characters." });
  });
export type CorrectionValues = z.infer<typeof correctionSchema>;
