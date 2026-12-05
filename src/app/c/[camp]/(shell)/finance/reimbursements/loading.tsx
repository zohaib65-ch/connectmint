import { BListSkeleton } from "@/features/finance/components/BShared";

export default function Loading() {
  return <BListSkeleton label="Loading reimbursements" rows={8} />;
}
