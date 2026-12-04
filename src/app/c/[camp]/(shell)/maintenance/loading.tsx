import { ListSkeleton } from "@/features/maintenance/components/Skeletons";

export default function Loading() {
  return <ListSkeleton label="Loading maintenance requests" rows={5} />;
}
