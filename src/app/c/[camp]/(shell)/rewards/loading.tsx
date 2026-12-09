import { PageSkeleton } from "@/features/common/Skeletons";

export default function Loading() {
  return <PageSkeleton label="Loading rewards" tabs hero="panel" rows={6} rowShape="square" rowHeight="h-20" side />;
}
