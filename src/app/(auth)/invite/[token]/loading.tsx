import { AuthFrame } from "@/features/auth/components/AuthFrame";
import { InvitationSkeleton } from "@/features/auth/components/InvitationSkeleton";

export default function Loading() {
  return (
    <AuthFrame>
      <InvitationSkeleton />
    </AuthFrame>
  );
}
