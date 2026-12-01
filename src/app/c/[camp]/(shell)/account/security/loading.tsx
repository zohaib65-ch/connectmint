import { AccountSkeleton } from "@/features/account/components/AccountSkeleton";

export default function Loading() {
  return <AccountSkeleton label="Loading your sessions" fields={3} rows={3} />;
}
