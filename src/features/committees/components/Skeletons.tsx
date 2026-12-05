import { mainSideGrid } from "@/components/shared/layout-classes";
import { Skeleton } from "@/components/ui/skeleton";

const rows = (n: number) => Array.from({ length: n }, (_, i) => i);

export function DirectorySkeleton() {
  return (
    <div role="status" aria-label="Loading committees" className="space-y-4">
      <div className="space-y-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <div className="flex flex-col gap-3 md:flex-row">
        <Skeleton className="h-11 w-full md:max-w-sm" />
        <Skeleton className="h-11 w-64" />
      </div>
      <div className="divide-y rounded-card border">
        {rows(6).map((i) => (
          <div key={i} className="flex items-center gap-3 p-4">
            <Skeleton className="size-10 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3 w-32" />
            </div>
            <Skeleton className="h-8 w-28" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Loading dashboard" className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {rows(4).map((i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
        <Skeleton className="h-40" />
        <div className="space-y-2">
          {rows(5).map((i) => (
            <Skeleton key={i} className="h-10" />
          ))}
        </div>
      </div>
      <div className="space-y-6">
        <Skeleton className="h-36" />
        <Skeleton className="h-36" />
      </div>
    </div>
  );
}

export function TableSkeleton({ label, count = 8 }: { label: string; count?: number }) {
  return (
    <div role="status" aria-label={label} className="space-y-4">
      <Skeleton className="h-10 w-full max-w-md" />
      <div className="flex gap-2">
        <Skeleton className="h-11 flex-1 md:max-w-sm" />
        <Skeleton className="h-11 w-36" />
      </div>
      <div className="divide-y rounded-card border">
        {rows(count).map((i) => (
          <div key={i} className="flex items-center gap-3 p-3">
            <Skeleton className="size-8 rounded-full" />
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="h-5 w-16" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function BoardSkeleton() {
  return (
    <div role="status" aria-label="Loading projects" className="space-y-4">
      <Skeleton className="h-11 w-full max-w-lg" />
      <div className="grid gap-4 md:grid-cols-3">
        {rows(3).map((c) => (
          <div key={c} className="space-y-3 rounded-card border p-3">
            <Skeleton className="h-5 w-28" />
            {rows(3).map((i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProjectSkeleton() {
  return (
    <div role="status" aria-label="Loading project" className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-4 w-56" />
        <Skeleton className="h-8 w-72 max-w-full" />
      </div>
      <div className={mainSideGrid}>
        <div className="space-y-3">
          <Skeleton className="h-3 w-full" />
          {rows(6).map((i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="size-5" />
              <Skeleton className="h-4 flex-1" />
            </div>
          ))}
        </div>
        <div className="space-y-2">
          {rows(4).map((i) => (
            <Skeleton key={i} className="h-4" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function FormSkeleton() {
  return (
    <div role="status" aria-label="Loading form" className="max-w-[720px] space-y-8">
      <Skeleton className="h-8 w-56" />
      {rows(4).map((f) => (
        <div key={f} className="space-y-3">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
      ))}
    </div>
  );
}
