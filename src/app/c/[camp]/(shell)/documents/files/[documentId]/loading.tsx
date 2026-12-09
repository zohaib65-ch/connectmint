import { PageSkeleton } from "@/features/common/Skeletons";

export default function Loading() {
  return <PageSkeleton label="Loading the document" crumb hero="preview" rows={3} side />;
}
