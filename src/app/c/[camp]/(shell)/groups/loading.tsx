import { Skeleton } from "@/components/ui/skeleton";

/** GRP-01 loading: header, tabs, search, chips and six group rows. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading groups" className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-11 w-36" />
      </div>
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-11 w-full" />
      <div className="flex gap-2">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-9 w-24" />
        ))}
      </div>
      <div className="divide-y rounded-card border">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex items-center gap-3 p-4">
            <Skeleton className="size-12 rounded-card" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-3 w-2/3" />
            </div>
            <Skeleton className="hidden h-11 w-24 sm:block" />
          </div>
        ))}
      </div>
    </div>
  );
}
