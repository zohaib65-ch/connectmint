import { PageSkeleton } from "@/features/common/Skeletons";

export default function Loading() {
  return <PageSkeleton label="Loading the staff directory" crumb toolbar rows={8} rowShape="round" />;
}
