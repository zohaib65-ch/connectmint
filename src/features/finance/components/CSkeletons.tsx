import { Skeleton } from "@/components/ui/skeleton";
import { mainSideGrid } from "@/components/shared/layout-classes";

function Header() {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <Skeleton className="h-11 w-40" />
    </div>
  );
}

function Rows({ rows, thumb }: { rows: number; thumb?: boolean }) {
  return (
    <div className="divide-y rounded-card border bg-card shadow-card">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3">
          {thumb ? <Skeleton className="size-10 shrink-0 rounded-control" /> : null}
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-48 max-w-full" />
            <Skeleton className="h-3 w-32" />
          </div>
          <Skeleton className="h-5 w-20 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/** FIN-05: tab skeleton and eight rows with square thumbnails. */
export function ReceiptsSkeleton() {
  return (
    <div role="status" aria-label="Loading receipts" className="w-full">
      <Header />
      <Skeleton className="mb-4 h-11 w-96 max-w-full" />
      <Rows rows={8} thumb />
    </div>
  );
}

/** FIN-07: tab skeleton, ten rows and a totals bar. */
export function ExpensesSkeleton() {
  return (
    <div role="status" aria-label="Loading expenses" className="w-full">
      <Header />
      <div className="mb-4 flex flex-wrap gap-3">
        <Skeleton className="h-11 w-48" />
        <Skeleton className="h-11 w-80 max-w-full" />
      </div>
      <Rows rows={10} />
      <Skeleton className="mt-4 h-14 w-full rounded-card" />
    </div>
  );
}

/** FIN-08: balance card with four bars, two lists of three rows. */
export function ExpenseDetailSkeleton() {
  return (
    <div role="status" aria-label="Loading the expense" className="w-full">
      <Header />
      <div className={mainSideGrid}>
        <div className="flex flex-col gap-6">
          <Rows rows={3} />
          <Rows rows={3} />
        </div>
        <div className="order-first space-y-3 rounded-card border bg-card p-4 shadow-card lg:order-none">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}

/** FIN-10: twelve rows. */
export function AuditSkeleton() {
  return (
    <div role="status" aria-label="Loading audit history" className="w-full">
      <Header />
      <Rows rows={12} />
    </div>
  );
}
