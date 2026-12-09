import { PageSkeleton } from "@/features/common/Skeletons";

export default function Loading() {
  return <PageSkeleton label="Loading the idea" crumb hero="panel" rows={3} narrow />;
}
