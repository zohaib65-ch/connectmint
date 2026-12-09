import { PageSkeleton } from "@/features/common/Skeletons";

export default function Loading() {
  return <PageSkeleton label="Loading facility management" crumb tabs rows={6} />;
}
