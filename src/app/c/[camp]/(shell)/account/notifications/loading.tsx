import { AccountSkeleton } from "@/features/account/components/AccountSkeleton";

export default function Loading() {
  return <AccountSkeleton label="Loading your notification settings" blocks={1} fields={8} width="max-w-[720px]" />;
}
