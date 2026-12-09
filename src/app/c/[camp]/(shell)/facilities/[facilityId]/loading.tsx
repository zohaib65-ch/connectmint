import { PageSkeleton } from "@/features/common/Skeletons";

export default function Loading() {
  return <PageSkeleton label="Loading facility" crumb hero="grid" rows={0} side />;
}
