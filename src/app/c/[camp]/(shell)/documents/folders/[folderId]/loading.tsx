import { PageSkeleton } from "@/features/common/Skeletons";

export default function Loading() {
  return <PageSkeleton label="Loading the folder" crumb toolbar rows={8} rowShape="square" />;
}
