import { PageSkeleton } from "@/features/common/Skeletons";

export default function Loading() {
  return <PageSkeleton label="Loading feedback management" crumb tabs toolbar rows={8} />;
}
