import type { Metadata } from "next";
import { AuthFrame } from "@/features/auth/components/AuthFrame";
import { ForgotPasswordForm } from "@/features/auth/components/ForgotPasswordForm";

export const metadata: Metadata = { title: "Reset your password" };

/** AUTH-02 */
export default function ForgotPasswordPage() {
  return (
    <AuthFrame>
      <ForgotPasswordForm />
    </AuthFrame>
  );
}
