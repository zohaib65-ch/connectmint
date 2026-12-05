import { BListSkeleton } from "@/features/finance/components/BShared";

export default function Loading() {
  return <BListSkeleton label="Loading approvals" rows={10} />;
}
