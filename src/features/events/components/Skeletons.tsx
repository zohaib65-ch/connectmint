import { mainSideGrid } from "@/components/shared/layout-classes";
import { Skeleton } from "@/components/ui/skeleton";

export function ListSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading events">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-10 w-full max-w-md" />
      {[0, 1, 2].map((g) => (
        <div key={g} className="w-full space-y-2">
          <Skeleton className="h-5 w-48" />
          {[0, 1].map((r) => (
            <div key={r} className="flex items-center gap-3 rounded-card border p-3">
              <Skeleton className="size-12 rounded-control" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3 w-1/3" />
              </div>
              <Skeleton className="h-5 w-20 rounded-full" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function BuilderSkeleton({ revision }: { revision?: boolean }) {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading the event builder">
      <Skeleton className="h-8 w-48" />
      {revision ? <Skeleton className="h-16 w-full" /> : null}
      <div className="flex gap-6">
        <div className="w-full max-w-[720px] space-y-6">
          {[3, 3, 3, 2, 2].map((n, i) => (
            <div key={i} className="space-y-3 rounded-card border p-4">
              <Skeleton className="h-5 w-32" />
              {Array.from({ length: n }, (_, j) => (
                <Skeleton key={j} className="h-10 w-full" />
              ))}
            </div>
          ))}
        </div>
        <Skeleton className="hidden h-64 w-[280px] lg:block" />
      </div>
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading the event">
      <div className="space-y-2">
        <Skeleton className="h-8 w-2/3 max-w-md" />
        <Skeleton className="h-5 w-24 rounded-full" />
      </div>
      <div className={mainSideGrid}>
        <div className="min-w-0 space-y-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-5 w-full max-w-sm" />
          ))}
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-4 w-full" />
          ))}
        </div>
        <div className="space-y-3 rounded-card border p-4">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    </div>
  );
}

export function ApprovalSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading the approval">
      <Skeleton className="h-8 w-48" />
      <div className="flex flex-col gap-6 lg:flex-row">
        <div className="flex-1 space-y-4">
          {Array.from({ length: 8 }, (_, i) =>
            i === 2 ? (
              <div key={i} className="grid gap-4 sm:grid-cols-2">
                {[0, 1].map((j) => (
                  <div key={j} className="flex items-center gap-3">
                    <Skeleton className="size-6 rounded-full" />
                    <Skeleton className="h-4 flex-1" />
                    <Skeleton className="h-5 w-16 rounded-full" />
                  </div>
                ))}
              </div>
            ) : (
              <div key={i} className="flex items-center gap-3">
                <Skeleton className="size-6 rounded-full" />
                <Skeleton className="h-4 flex-1" />
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
            ),
          )}
        </div>
        <div className="w-full space-y-4 lg:w-80">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    </div>
  );
}

export function CheckInSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading check-in">
      <Skeleton className="h-8 w-40" />
      <div className="grid grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-16" />
        ))}
      </div>
      <Skeleton className="h-10 w-48" />
      <Skeleton className="aspect-[4/3] w-full max-w-lg" />
    </div>
  );
}

export function AttendeesSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading registrations">
      <Skeleton className="h-8 w-40" />
      <div className="flex gap-3 overflow-hidden">
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-16 w-32 shrink-0" />
        ))}
      </div>
      <Skeleton className="h-10 w-80" />
      <div className="space-y-2">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-11 w-full" />
        ))}
      </div>
    </div>
  );
}

export function TicketSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading your ticket">
      <Skeleton className="h-8 w-40" />
      <div className="flex max-w-[720px] flex-col gap-6 md:flex-row">
        <Skeleton className="mx-auto size-[280px] md:mx-0" />
        <div className="flex-1 space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-5 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}
