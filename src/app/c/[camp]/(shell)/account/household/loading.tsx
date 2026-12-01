import { AccountSkeleton } from "@/features/account/components/AccountSkeleton";

export default function Loading() {
  return <AccountSkeleton label="Loading your household" blocks={1} rows={6} width="max-w-[720px]" />;
}
