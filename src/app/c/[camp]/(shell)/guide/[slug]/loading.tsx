import { Skeleton } from "@/components/ui/skeleton";

/** GDE-02 loading: title bar, a 3-item meta skeleton and 8 paragraph lines. */
export default function Loading() {
  const widths = ["w-full", "w-11/12", "w-4/5", "w-full", "w-3/4", "w-10/12", "w-full", "w-2/3"];
  return (
    <div role="status" aria-label="Loading the article" className="space-y-6">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-8 w-72 max-w-full" />
      <div className="flex flex-wrap gap-3">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-4 w-20" />
      </div>
      <div className="max-w-[720px] space-y-3">
        {widths.map((w, i) => (
          <Skeleton key={i} className={`h-4 ${w}`} />
        ))}
      </div>
    </div>
  );
}
