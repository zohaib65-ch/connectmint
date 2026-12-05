import {
  CardsSkeleton,
  GridSkeleton,
  MapSkeleton,
  RowsSkeleton,
  StatsSkeleton,
  StripSkeleton,
  HomeHeading,
} from "@/features/home/components/HomeSections";

export default function Loading() {
  return (
    <>
      <HomeHeading />
      <div role="status" aria-label="Loading Home" className="space-y-6">
        <StripSkeleton />
        <GridSkeleton />
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            <CardsSkeleton title="coming up" />
            <RowsSkeleton title="notices" />
          </div>
          <div className="space-y-6 lg:col-span-4">
            <StatsSkeleton />
            <MapSkeleton />
          </div>
        </div>
      </div>
    </>
  );
}
