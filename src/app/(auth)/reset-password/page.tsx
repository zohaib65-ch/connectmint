import type { Metadata } from "next";
import { AuthFrame } from "@/features/auth/components/AuthFrame";
import { ResetPasswordForm } from "@/features/auth/components/ResetPasswordForm";

export const metadata: Metadata = { title: "Choose a new password", referrer: "no-referrer" };

/** AUTH-03. The token is read client-side and removed from the address bar straight away (rule 4). */
export default function ResetPasswordPage() {
  return (
    <AuthFrame>
      <ResetPasswordForm />
    </AuthFrame>
  );
}
