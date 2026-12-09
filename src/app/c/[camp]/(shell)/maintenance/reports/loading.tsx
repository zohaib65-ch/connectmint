import { PageSkeleton } from "@/features/common/Skeletons";

export default function Loading() {
  return <PageSkeleton label="Loading maintenance reports" crumb toolbar hero="panel" rows={6} rowHeight="h-4" />;
}
