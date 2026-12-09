import { PageSkeleton } from "@/features/common/Skeletons";

export default function Loading() {
  return <PageSkeleton label="Loading feedback" tabs toolbar rows={6} rowShape="vote" rowHeight="h-20" />;
}
