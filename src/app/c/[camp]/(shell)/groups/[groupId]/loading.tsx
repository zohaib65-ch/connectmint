import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** GRP-03…06 loading: group header, tabs and a chat-shaped body. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading the group" className="space-y-4">
      <div className="flex items-center gap-3">
        <Skeleton className="size-11 rounded-card" />
        <div className="space-y-2">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-3 w-32" />
        </div>
      </div>
      <Skeleton className="h-10 w-80 max-w-full" />
      <div className="space-y-4 rounded-card border p-4">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className={cn("h-12 rounded-2xl", i % 2 ? "ms-auto w-1/2" : "w-2/3")} />
        ))}
        <Skeleton className="h-20 w-full" />
      </div>
    </div>
  );
}
