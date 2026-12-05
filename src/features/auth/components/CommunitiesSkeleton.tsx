import { Skeleton } from "@/components/ui/skeleton";

/** AUTH-08 loading: header plus four Item-shaped rows (circle and two lines). */
export function CommunitiesSkeleton() {
  return (
    <div role="status" aria-label="Loading your communities" className="space-y-6">
      <div className="flex items-center gap-3">
        <Skeleton className="size-12 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-28" />
        </div>
      </div>
      <div className="divide-y rounded-card border bg-card shadow-card">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex items-center gap-3 p-4">
            <Skeleton className="size-10 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
