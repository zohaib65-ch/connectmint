import { Skeleton } from "@/components/ui/skeleton";

/** MSG-04 loading: the announcements card with three lines and eight channel rows. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading channels" className="space-y-5 p-4">
      <Skeleton className="h-7 w-32" />
      <div className="space-y-2 rounded-card border p-4">
        <Skeleton className="h-5 w-48" />
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-4 w-full" />
        ))}
      </div>
      <div className="divide-y rounded-card border">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex items-center gap-3 p-4">
            <Skeleton className="size-10 rounded-full" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        ))}
      </div>
    </div>
  );
}
