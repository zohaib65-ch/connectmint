import { RowsSkeleton } from "@/features/meetings/components/Skeletons";

export default function Loading() {
  return <RowsSkeleton label="Loading volunteers" rows={5} />;
}
