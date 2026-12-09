import type { Metadata } from "next";
import { AdminLoginForm } from "@/features/auth/components/AdminLoginForm";
import { AuthCard } from "@/features/auth/components/AuthCard";
import { AuthFrame } from "@/features/auth/components/AuthFrame";

export const metadata: Metadata = { title: "Platform console sign in" };

/** /platform/login: CollabMint platform admin only. Opens /platform. */
export default function PlatformLoginPage() {
  return (
    <AuthFrame>
      <AuthCard title="Platform console login" description="CollabMint platform admins only. Manage camps, plans, invoices and support.">
        <AdminLoginForm portal="platform" />
      </AuthCard>
    </AuthFrame>
  );
}
