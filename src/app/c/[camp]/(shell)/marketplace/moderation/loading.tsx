import { PageSkeleton } from "@/features/common/Skeletons";

export default function Loading() {
  return <PageSkeleton label="Loading the marketplace" tabs toolbar rows={6} rowShape="round" rowHeight="h-20" />;
}
