import { Skeleton } from "@/components/ui/skeleton";

/** Shaped like the app shell: sidebar, top bar, page header and two content blocks. */
export function ShellSkeleton() {
  return (
    <div role="status" aria-label="Loading your community" className="flex min-h-svh">
      <div className="hidden w-64 shrink-0 flex-col gap-3 border-r bg-card p-3 lg:flex">
        <Skeleton className="h-12 w-full" />
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-9 w-full" />
        ))}
      </div>
      <div className="flex flex-1 flex-col">
        <div className="flex h-14 items-center gap-3 border-b bg-card px-4">
          <Skeleton className="size-8" />
          <Skeleton className="h-5 w-32" />
        </div>
        <div className="mx-auto w-full max-w-[1200px] space-y-6 px-4 pt-6 md:px-6 lg:px-8">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      </div>
    </div>
  );
}
