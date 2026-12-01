import { Skeleton } from "@/components/ui/skeleton";

/** DIR-01, DIR-02 (phone) and DIR-03: header, tabs and search, then 8 row skeletons. */
export function DirectoryListSkeleton({ square, table }: { square?: boolean; table?: boolean }) {
  return (
    <div className="mx-auto max-w-[960px]" aria-busy="true" aria-label="Loading">
      <Skeleton className="mb-2 h-8 w-40" />
      <Skeleton className="mb-6 h-5 w-72 max-w-full" />
      <Skeleton className="mb-4 h-11 w-72 max-w-full" />
      <Skeleton className="mb-4 h-11 w-full" />
      {table ? (
        <div className="mb-4 hidden space-y-2 rounded-card border p-3 md:block">
          <Skeleton className="h-8 w-full" />
          {Array.from({ length: 10 }, (_, i) => (
            <div key={i} className="flex gap-4">
              <Skeleton className="h-6 w-24" />
              <Skeleton className="h-6 flex-1" />
              <Skeleton className="h-6 w-16" />
            </div>
          ))}
        </div>
      ) : null}
      <div className={`divide-y rounded-card border ${table ? "md:hidden" : ""}`}>
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex min-h-16 items-center gap-3 px-3.5 py-3">
            <Skeleton className={square ? "size-10 rounded-control" : "size-10 rounded-full"} />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-24" />
            </div>
            <Skeleton className="h-6 w-20 rounded-control" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** DIR-04: avatar, name, two buttons and an About card with 4 lines. */
export function ProfileSkeleton() {
  return (
    <div className="mx-auto max-w-[960px] lg:grid lg:grid-cols-[320px_1fr] lg:gap-6" aria-busy="true" aria-label="Loading">
      <div className="mb-6 space-y-3 rounded-card border p-4">
        <Skeleton className="size-16 rounded-full" />
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
      </div>
      <div className="space-y-2 rounded-card border p-4">
        <Skeleton className="mb-3 h-5 w-20" />
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-4 w-full" />
        ))}
      </div>
    </div>
  );
}

/** DIR-05: header chip, 3 meta lines and an Adults card with 2 rows. */
export function HouseholdSkeleton() {
  return (
    <div className="mx-auto max-w-[720px] space-y-6" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-8 w-40" />
      <div className="space-y-2">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-4 w-56" />
        ))}
      </div>
      <div className="space-y-3 rounded-card border p-4">
        <Skeleton className="h-5 w-20" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
      </div>
    </div>
  );
}
