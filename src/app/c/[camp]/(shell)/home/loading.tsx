import { Skeleton } from "@/components/ui/skeleton";
import { GridSkeleton, MapSkeleton, RowsSkeleton, StatsSkeleton, StripSkeleton } from "@/features/home/components/HomeSections";

export default function Loading() {
  return (
    <div role="status" aria-label="Loading Home" className="space-y-6">
      <Skeleton className="h-8 w-56" />
      <StripSkeleton />
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <RowsSkeleton title="notices" />
          <RowsSkeleton rows={4} title="coming up" />
        </div>
        <div className="space-y-6 lg:col-span-4">
          <GridSkeleton />
          <StatsSkeleton />
          <MapSkeleton />
        </div>
      </div>
    </div>
  );
}
