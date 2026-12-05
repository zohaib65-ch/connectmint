import { Skeleton } from "@/components/ui/skeleton";

function Header() {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-11 w-full sm:w-56" />
    </div>
  );
}

function Stats() {
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-card border bg-border lg:grid-cols-4">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="space-y-2 bg-card px-4 py-3">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-7 w-28" />
        </div>
      ))}
    </div>
  );
}

function Rows({ count, grouped }: { count: number; grouped?: boolean }) {
  return (
    <div className="divide-y rounded-card border bg-card shadow-card">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={`flex items-center gap-4 px-4 py-3 ${grouped && i % 4 === 0 ? "bg-muted/50" : ""}`}>
          <Skeleton className="h-4 w-40" />
          <Skeleton className="ml-auto h-4 w-20" />
          <Skeleton className="hidden h-4 w-20 md:block" />
          <Skeleton className="hidden h-4 w-20 md:block" />
        </div>
      ))}
    </div>
  );
}

/** FIN-01: header, four stat blocks, a three-line card and eight table rows. */
export function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Loading the budget" className="w-full space-y-6">
      <Header />
      <Stats />
      <div className="space-y-2 rounded-card border bg-card p-4 shadow-card">
        <Skeleton className="h-5 w-56" />
        <Skeleton className="h-4 w-full max-w-md" />
        <Skeleton className="h-4 w-full max-w-sm" />
      </div>
      <Rows count={8} />
    </div>
  );
}

/** FIN-06: summary plus ten grouped rows. */
export function AllocationsSkeleton() {
  return (
    <div role="status" aria-label="Loading allocations" className="w-full space-y-6">
      <Header />
      <Stats />
      <Rows count={10} grouped />
    </div>
  );
}

/** FIN-11: tab bar, a chart-shaped block and eight rows. */
export function ReportsSkeleton() {
  return (
    <div role="status" aria-label="Loading reports" className="w-full space-y-6">
      <Header />
      <Skeleton className="h-11 w-80 max-w-full" />
      <Skeleton className="h-64 w-full rounded-card" />
      <Rows count={8} />
    </div>
  );
}

/** FIN-12: tab bar and a form/table block. */
export function SettingsSkeleton() {
  return (
    <div role="status" aria-label="Loading finance settings" className="w-full space-y-6">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-11 w-80 max-w-full" />
      <div className="space-y-4 rounded-card border bg-card p-4 shadow-card">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-11 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
