import { RowsSkeleton } from "@/features/meetings/components/Skeletons";

export default function Loading() {
  return <RowsSkeleton label="Loading meetings" rows={5} side />;
}
