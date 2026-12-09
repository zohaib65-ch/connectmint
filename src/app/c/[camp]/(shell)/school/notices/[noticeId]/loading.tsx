import { PageSkeleton } from "@/features/common/Skeletons";

export default function Loading() {
  return <PageSkeleton label="Loading the notice" crumb rows={8} rowHeight="h-4" narrow />;
}
