import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div role="status" aria-label="Loading tools" className="space-y-6">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-11 w-full max-w-md" />
      {[0, 1].map((s) => (
        <div key={s} className="grid gap-2 lg:grid-cols-2">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ))}
    </div>
  );
}
