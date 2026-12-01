import { Skeleton } from "@/components/ui/skeleton";

/** ACC-01 loading: avatar circle, four field skeletons and a badge row. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading your profile" className="max-w-[640px] space-y-6">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="size-16 rounded-full" />
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="space-y-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
      <div className="flex gap-2">
        <Skeleton className="h-7 w-24" />
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-7 w-28" />
      </div>
    </div>
  );
}
