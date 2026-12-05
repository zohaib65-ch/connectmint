import { mainSideGrid } from "@/components/shared/layout-classes";
import { Skeleton } from "@/components/ui/skeleton";

/** COM-08 and COM-10: a tab bar, row skeletons with a square date block, and an optional side card. */
export function RowsSkeleton({ label, rows = 5, side = false }: { label: string; rows?: number; side?: boolean }) {
  return (
    <div role="status" aria-label={label} className={mainSideGrid}>
      <div className="space-y-3">
        <Skeleton className="h-10 w-64" />
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex items-center gap-3 rounded-card border p-3">
            <Skeleton className="size-12 shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
      {side ? <Skeleton className="h-64 w-full" /> : null}
    </div>
  );
}

/** COM-09: header, tab bar and a text block. */
export function MeetingSkeleton() {
  return (
    <div role="status" aria-label="Loading meeting" className="w-full max-w-[960px] space-y-4">
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-8 w-72" />
      <Skeleton className="h-4 w-80 max-w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

/** COM-11: a stat row, four table blocks and a chart block. */
export function ReportSkeleton() {
  return (
    <div role="status" aria-label="Loading report" className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-20" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-40" />
        ))}
      </div>
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

/** COM-12: a breadcrumb bar and eight table rows. */
export function DocumentsSkeleton() {
  return (
    <div role="status" aria-label="Loading committee documents" className="space-y-3">
      <Skeleton className="h-6 w-72" />
      {Array.from({ length: 8 }, (_, i) => (
        <Skeleton key={i} className="h-11 w-full" />
      ))}
    </div>
  );
}
