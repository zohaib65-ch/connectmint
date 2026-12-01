import { Skeleton } from "@/components/ui/skeleton";

/** ADM-09 loading: viewer block and four version rows. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading camp map" className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Skeleton className="aspect-[4/3] w-full rounded-card lg:col-span-2" />
        <div className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}
