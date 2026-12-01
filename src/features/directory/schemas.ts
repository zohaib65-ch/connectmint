import { z } from "zod";

export const HOUSE_PATTERN = /^[A-Za-z0-9-]{1,10}$/;
export const houseMessage = "Enter a house number like 214 or 12-B.";

export const filterSchema = z.object({
  house: z
    .string()
    .trim()
    .refine((v) => v === "" || HOUSE_PATTERN.test(v), houseMessage),
  interest: z.array(z.string()).max(5, "Pick up to 5 interests."),
  membership: z.string(),
  status: z.string(),
  category: z.string(),
});
export type FilterValues = z.infer<typeof filterSchema>;

export const introductionSchema = z.object({
  note: z
    .string()
    .trim()
    .min(10, "Say who you are and why you'd like to connect, in 10 to 300 characters.")
    .max(300, "Say who you are and why you'd like to connect, in 10 to 300 characters."),
});

export const inviteSchema = (name: string) =>
  z.object({
    target: z.string().min(1, `Choose where to invite ${name}.`),
    note: z.string().trim().max(300, "Keep the note under 300 characters."),
  });

/** URL values: digits/letters/hyphen only, so nothing else reaches the API. */
export const cleanHouse = (v: string | undefined) => (v && HOUSE_PATTERN.test(v.trim()) ? v.trim() : undefined);
export const cleanPage = (v: string | undefined) => Math.max(Number.parseInt(v ?? "", 10) || 1, 1);
