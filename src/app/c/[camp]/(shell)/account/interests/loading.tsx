import { AccountSkeleton } from "@/features/account/components/AccountSkeleton";

export default function Loading() {
  return <AccountSkeleton label="Loading interests" chips={3} />;
}
