import { PageSkeleton } from "@/features/common/Skeletons";

export default function Loading() {
  return <PageSkeleton label="Loading the listing" crumb rows={4} rowShape="round" rowHeight="h-4" side />;
}
