import { mainSideGrid } from "@/components/shared/layout-classes";
import { Skeleton } from "@/components/ui/skeleton";

/** GDE-01 loading: header, search bar, tab row, map card and 6 rows. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading the Camp Guide" className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className={mainSideGrid}>
        <div className="space-y-4">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full sm:w-3/4" />
          <Skeleton className="h-28 w-full lg:hidden" />
          <div className="divide-y rounded-card border">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="space-y-2 p-4">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3 w-4/5" />
              </div>
            ))}
          </div>
        </div>
        <Skeleton className="hidden h-36 w-full lg:block" />
      </div>
    </div>
  );
}
