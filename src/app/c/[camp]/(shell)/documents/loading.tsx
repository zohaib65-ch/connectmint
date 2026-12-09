import { PageSkeleton } from "@/features/common/Skeletons";

export default function Loading() {
  return <PageSkeleton label="Loading documents" toolbar rows={9} rowShape="square" />;
}
