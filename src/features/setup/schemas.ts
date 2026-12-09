import { BRAND } from "@/lib/brand-colors";
import { z } from "zod";

const email = (required: string) => z.string().trim().min(1, required).email("Enter an email address like office@example.com.");
const optionalText = (max: number, message: string) => z.string().trim().max(max, message).optional().or(z.literal(""));

export const SLUG_RULE = "Enter a web address for your camp.";

export const createCampSchema = z.object({
  name: z.string().trim().min(1, "Enter your camp's name.").min(2, "Enter your camp's name.").max(80, "Use 80 characters or fewer."),
  // Any input is accepted and turned into a valid address; only an empty one is rejected.
  slug: z
    .string()
    .transform((v) => slugify(v) || "camp")
    .pipe(z.string().min(1, SLUG_RULE)),
  timeZone: z.string().min(1, "Choose your camp's time zone."),
  currency: z.string().regex(/^[A-Z]{3}$/, "Choose the currency your camp uses."),
  locale: z.string().min(1, "Choose a language and region."),
  billingCycle: z.enum(["monthly", "annual"]),
  planKey: z.enum(["starter", "plus", "premium"], { message: "Choose a plan to continue." }),
});
export type CreateCampValues = z.infer<typeof createCampSchema>;

/** Turns a camp name into a web address candidate. */
export function slugify(name: string): string {
  const s = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^[^a-z]+/, "")
    .replace(/-+$/, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return s;
}

export const brandSchema = z.object({
  brandColor: z.string().regex(/^#?[0-9a-fA-F]{6}$/, `Enter a colour as a six-digit hex code, such as ${BRAND.royal}.`),
  logo: z.array(z.object({ uploadId: z.string().optional(), status: z.string() }).passthrough()),
  displayName: z.string().trim().min(2, "Enter the name residents will see.").max(80, "Enter the name residents will see."),
  tagline: z.string().trim().min(10, "Describe your community in at least 10 characters.").max(280, "Use 280 characters or fewer."),
  about: optionalText(4000, "Use 4,000 characters or fewer."),
  welcomeMessage: optionalText(1000, "Use 1,000 characters or fewer."),
  contactEmail: email("Enter an email residents can contact."),
  contactPhone: z
    .string()
    .trim()
    .regex(/^(\+?\d[\d\s-]{5,24})?$/, "Enter a phone number with 7 to 20 digits.")
    .refine(
      (v) => v === "" || (v.replace(/\D/g, "").length >= 7 && v.replace(/\D/g, "").length <= 20),
      "Enter a phone number with 7 to 20 digits.",
    )
    .optional()
    .or(z.literal("")),
  address: optionalText(300, "Use 300 characters or fewer."),
});
export type BrandValues = z.infer<typeof brandSchema>;

export const facilityTypes = [
  { value: "pool", label: "Pool" },
  { value: "hall", label: "Hall" },
  { value: "court", label: "Court" },
  { value: "gym", label: "Gym" },
  { value: "playground", label: "Playground" },
  { value: "meeting_room", label: "Meeting room" },
  { value: "other", label: "Other" },
] as const;

export const facilitySchema = z.object({
  name: z.string().trim().min(2, "Enter a facility name.").max(80, "Enter a facility name."),
  type: z.enum(["pool", "hall", "court", "gym", "playground", "meeting_room", "other"], { message: "Choose a facility type." }),
  capacity: z
    .string()
    .regex(/^\d+$/, "Enter a capacity between 1 and 1,000 people.")
    .refine((v) => Number(v) >= 1 && Number(v) <= 1000, "Enter a capacity between 1 and 1,000 people."),
});
export type FacilityValues = z.infer<typeof facilitySchema>;

export const committeeTypes = [
  { value: "social", label: "Social" },
  { value: "children", label: "Children's" },
  { value: "youth", label: "Youth" },
  { value: "welcome", label: "Welcome Wagon" },
  { value: "sports", label: "Sports" },
  { value: "cultural", label: "Cultural" },
  { value: "facilities", label: "Facilities" },
  { value: "other", label: "Other" },
] as const;

export const committeeSchema = z.object({
  name: z.string().trim().min(2, "Enter a committee name.").max(80, "Enter a committee name."),
  type: z.enum(["social", "children", "youth", "welcome", "sports", "cultural", "facilities", "other"], {
    message: "Choose a committee type.",
  }),
  visibility: z.enum(["public", "private"], { message: "Choose who can see and join." }),
});
export type CommitteeValues = z.infer<typeof committeeSchema>;

export const policyCategories = [
  { value: "community_rules", label: "Community rules" },
  { value: "safety", label: "Safety" },
  { value: "facilities", label: "Facilities" },
  { value: "privacy", label: "Privacy" },
  { value: "pets_parking", label: "Pets and parking" },
  { value: "other", label: "Other" },
  { value: "custom", label: "Custom" },
] as const;

export const policySchema = z.object({
  title: z.string().trim().min(3, "Enter a policy title.").max(120, "Enter a policy title."),
  category: z.enum(["community_rules", "safety", "facilities", "privacy", "pets_parking", "other", "custom"], {
    message: "Choose a category.",
  }),
  effectiveDate: z.string().min(1, "Choose the date this policy takes effect."),
  body: z.string().trim().min(20, "Write the policy in at least 20 characters.").max(20000, "Use 20,000 characters or fewer."),
});
export type PolicyValues = z.infer<typeof policySchema>;

export const grades = ["Pre-K", "KG", ...Array.from({ length: 12 }, (_, i) => `Grade ${i + 1}`)];

export const schoolSchema = z
  .object({
    schools: z
      .array(
        z
          .object({
            id: z.string().optional(),
            name: z.string().trim().min(2, "Enter the school's name.").max(120, "Enter the school's name."),
            gradeFrom: z.string().min(1, "Choose the grades this school teaches."),
            gradeTo: z.string().min(1, "Choose the grades this school teaches."),
            contactEmail: z.string().trim().email("Enter an email address like office@school.org.").optional().or(z.literal("")),
            website: z
              .string()
              .trim()
              .regex(/^https:\/\/\S+$/, "Enter a web address starting with https://.")
              .optional()
              .or(z.literal("")),
          })
          .refine((s) => !s.gradeFrom || !s.gradeTo || grades.indexOf(s.gradeTo) >= grades.indexOf(s.gradeFrom), {
            path: ["gradeTo"],
            message: "The last grade can't be before the first.",
          }),
      )
      .max(10, "Add up to 10 schools."),
    termStart: z.string().optional().or(z.literal("")),
    termEnd: z.string().optional().or(z.literal("")),
  })
  .refine((v) => !v.termStart || !v.termEnd || v.termEnd > v.termStart, {
    path: ["termEnd"],
    message: "The term must end after it starts.",
  });
export type SchoolValues = z.infer<typeof schoolSchema>;

export const financeSchema = z
  .object({
    hasFiscalYear: z.boolean(),
    fiscalStart: z.string().optional().or(z.literal("")),
    fiscalEnd: z.string().optional().or(z.literal("")),
    prohibitSelfApproval: z.boolean(),
    requireReceipts: z.boolean(),
  })
  .refine(
    (v) => {
      if (v.hasFiscalYear) return true;
      if (!v.fiscalStart || !v.fiscalEnd) return false;
      const days = Math.round((Date.parse(v.fiscalEnd) - Date.parse(v.fiscalStart)) / 86_400_000) + 1;
      return days === 365 || days === 366;
    },
    { path: ["fiscalEnd"], message: "Choose a start and end date one year apart." },
  );
export type FinanceValues = z.infer<typeof financeSchema>;

export const inviteSchema = z
  .object({
    emails: z.string().trim().min(1, "Enter at least one email address."),
    role: z.string().min(1, "Choose a role."),
    houseNumber: z.string().trim().optional().or(z.literal("")),
    message: z.string().trim().max(500, "Use 500 characters or fewer.").optional().or(z.literal("")),
  })
  .refine((v) => v.role !== "resident" || Boolean(v.houseNumber), {
    path: ["houseNumber"],
    message: "Enter a house number for residents.",
  });
export type InviteValues = z.infer<typeof inviteSchema>;

export const codeSchema = z.object({
  label: z.string().trim().min(2, "Enter a label for this code.").max(60, "Use 60 characters or fewer."),
  maxUses: z.string().regex(/^\d*$/, "Enter a whole number of uses, or leave it empty.").optional().or(z.literal("")),
  expiresAt: z.string().min(1, "Choose when this code stops working."),
  requireAdminVerification: z.boolean(),
});
export type CodeValues = z.infer<typeof codeSchema>;

export function splitEmails(raw: string): string[] {
  return raw
    .split(/[\s,;]+/)
    .map((e) => e.trim())
    .filter(Boolean);
}
