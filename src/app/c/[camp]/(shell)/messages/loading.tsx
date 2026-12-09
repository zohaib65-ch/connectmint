import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** MSG-02 loading: header, six alternating bubbles and the composer. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading the conversation" className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b p-4">
        <Skeleton className="size-10 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3 w-24" />
        </div>
      </div>
      <div className="flex-1 space-y-4 p-4">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className={cn("h-12 rounded-2xl", i % 2 ? "ms-auto w-1/2" : "w-2/3")} />
        ))}
      </div>
      <div className="border-t p-3">
        <Skeleton className="h-20 w-full" />
      </div>
    </div>
  );
}
