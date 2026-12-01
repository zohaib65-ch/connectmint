import { Skeleton } from "@/components/ui/skeleton";

/** Route loading states shaped like each account page (header, then blocks or rows). */
export function AccountSkeleton({
  label,
  blocks = 0,
  fields = 0,
  rows = 0,
  chips = 0,
  width = "max-w-[640px]",
}: {
  label: string;
  blocks?: number;
  fields?: number;
  rows?: number;
  chips?: number;
  width?: string;
}) {
  return (
    <div role="status" aria-label={label} className={`${width} space-y-6`}>
      <Skeleton className="h-8 w-56" />
      {Array.from({ length: blocks }, (_, i) => (
        <Skeleton key={`b${i}`} className="h-36 w-full rounded-card" />
      ))}
      {Array.from({ length: chips }, (_, i) => (
        <div key={`c${i}`} className="space-y-3">
          <Skeleton className="h-5 w-32" />
          <div className="flex flex-wrap gap-2">
            {[20, 28, 24, 16, 32].map((w) => (
              <Skeleton key={w} className="h-11 rounded-control" style={{ width: `${w * 4}px` }} />
            ))}
          </div>
        </div>
      ))}
      {Array.from({ length: fields }, (_, i) => (
        <div key={`f${i}`} className="space-y-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
      {Array.from({ length: rows }, (_, i) => (
        <div key={`r${i}`} className="flex items-center gap-3">
          <Skeleton className="size-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}
