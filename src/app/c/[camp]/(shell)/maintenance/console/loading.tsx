import { ListSkeleton } from "@/features/maintenance/components/Skeletons";

export default function Loading() {
  return <ListSkeleton label="Loading the maintenance console" rows={10} stats />;
}
