import { z } from "zod";

// Privacy, interests and correction schemas live in @/features/profile-forms/schemas (shared with onboarding).

const digits = (v: string) => v.replace(/\D/g, "").length;

export const profileSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name.").max(80, "Use 80 characters or fewer."),
  phone: z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\+?[\d\s-]+$/.test(v) && digits(v) >= 7 && digits(v) <= 20), "Enter a phone number with 7 to 20 digits."),
  bio: z.string().trim().max(280, "Keep your bio under 280 characters."),
  photo: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      size: z.number(),
      type: z.string(),
      status: z.string(),
      progress: z.number(),
      uploadId: z.string().optional(),
      url: z.string().optional(),
      error: z.string().optional(),
    }),
  ),
});
export type ProfileValues = z.infer<typeof profileSchema>;

const channel = z.object({
  key: z.string(),
  inApp: z.boolean(),
  push: z.boolean(),
  email: z.boolean(),
  mentionsOnly: z.boolean().optional(),
});

export const notificationSchema = z
  .object({
    categories: z.array(channel),
    quietHours: z.object({ enabled: z.boolean(), from: z.string(), to: z.string() }),
  })
  .superRefine((v, ctx) => {
    if (!v.quietHours.enabled) return;
    if (!v.quietHours.from || !v.quietHours.to)
      ctx.addIssue({ code: "custom", path: ["quietHours", "from"], message: "Choose when quiet hours start and end." });
    else if (v.quietHours.from === v.quietHours.to)
      ctx.addIssue({ code: "custom", path: ["quietHours", "to"], message: "Start and end can't be the same time." });
  });
export type NotificationValues = z.infer<typeof notificationSchema>;

export const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password."),
    newPassword: z.string().min(12, "Use at least 12 characters.").max(128, "Use 128 characters or fewer."),
    confirmPassword: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.newPassword && v.newPassword === v.currentPassword)
      ctx.addIssue({ code: "custom", path: ["newPassword"], message: "Choose a password you haven't used here." });
    if (v.confirmPassword !== v.newPassword)
      ctx.addIssue({ code: "custom", path: ["confirmPassword"], message: "The passwords don't match." });
  });
export type PasswordValues = z.infer<typeof passwordSchema>;
