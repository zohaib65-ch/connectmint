import { z } from "zod";

const email = z
  .string()
  .trim()
  .min(1, "Enter your email address.")
  .max(254, "Enter an email address like name@example.com.")
  .email("Enter an email address like name@example.com.");

export const newPassword = z.string().min(12, "Use at least 12 characters.").max(128, "Use 128 characters or fewer.");
const name = z.string().trim().min(1, "Enter your full name.").min(2, "Enter your full name.").max(80, "Use 80 characters or fewer.");
const terms = z.boolean().refine((v) => v, "Agree to the terms to create your account.");

export const signInSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password."),
  remember: z.boolean().optional(),
});
export type SignInValues = z.infer<typeof signInSchema>;

export const forgotSchema = z.object({ email });
export type ForgotValues = z.infer<typeof forgotSchema>;

export const resetSchema = z.object({ password: newPassword, confirm: z.string() }).refine((v) => v.password === v.confirm, {
  path: ["confirm"],
  message: "The passwords don't match. Type the same password in both fields.",
});
export type ResetValues = z.infer<typeof resetSchema>;

export const registerSchema = z.object({ name, email, password: newPassword, acceptTerms: terms });
export type RegisterValues = z.infer<typeof registerSchema>;

/** AUTH-04: the invited email is used, so no email field. */
export const inviteRegisterSchema = z.object({ name, password: newPassword, acceptTerms: terms });
export type InviteRegisterValues = z.infer<typeof inviteRegisterSchema>;

export const codeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "Enter the code from your camp.")
    .regex(/^[A-Za-z0-9-]+$/, "Codes use letters, numbers and hyphens only.")
    .min(6, "Enter the code from your camp.")
    .max(16, "Enter the code from your camp."),
});
export type CodeValues = z.infer<typeof codeSchema>;

export const houseSchema = z.object({
  houseNumber: z
    .string()
    .trim()
    .min(1, "Enter your house number, as shown on your gate.")
    .regex(/^[A-Za-z0-9]{1,10}$/, "Enter your house number, as shown on your gate."),
});
export type HouseValues = z.infer<typeof houseSchema>;

export const otpSchema = z.object({ code: z.string().regex(/^\d{6}$/, "Enter all 6 digits of the code.") });
export type OtpValues = z.infer<typeof otpSchema>;
