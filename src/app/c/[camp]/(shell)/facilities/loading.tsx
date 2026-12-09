import { PageSkeleton } from "@/features/common/Skeletons";

export default function Loading() {
  return <PageSkeleton label="Loading facilities" toolbar rows={6} rowShape="square" rowHeight="h-[72px]" />;
}
