import { Skeleton } from "@/components/ui/skeleton";

/** MAP-01 loading: header skeleton and a viewer-sized block. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading camp map" className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-56" />
      </div>
      <Skeleton className="aspect-[4/3] max-h-[70vh] min-h-80 w-full rounded-card" />
    </div>
  );
}
