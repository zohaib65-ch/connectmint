import { AccountSkeleton } from "@/features/account/components/AccountSkeleton";

export default function Loading() {
  return <AccountSkeleton label="Loading your privacy settings" blocks={3} />;
}
