import { Skeleton } from "@/components/ui/skeleton";

function Header() {
  return (
    <div className="mb-6 space-y-2">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-4 w-80 max-w-full" />
    </div>
  );
}

/** MNT-01 and MNT-04 shape: header, tab bar, rows (title line, badge pill, meta line). */
export function ListSkeleton({ label, rows = 5, stats = false }: { label: string; rows?: number; stats?: boolean }) {
  return (
    <div role="status" aria-label={label} className="mx-auto w-full max-w-[960px]">
      <Header />
      {stats ? <Skeleton className="mb-4 h-20 w-full" /> : null}
      <Skeleton className="mb-4 h-11 w-72 max-w-full" />
      <div className="divide-y rounded-card border bg-card">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="space-y-2 px-4 py-3">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-5 w-24 rounded-full" />
            <Skeleton className="h-3 w-32" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** MNT-02: field-shaped blocks per section. */
export function FormSkeleton() {
  return (
    <div role="status" aria-label="Loading the request form" className="mx-auto w-full max-w-[720px]">
      <Header />
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="mb-6 space-y-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-11 w-full" />
        </div>
      ))}
    </div>
  );
}

/** MNT-03: summary card, tab bar and four message bubbles. */
export function DetailSkeleton() {
  return (
    <div role="status" aria-label="Loading the request" className="grid gap-6 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-8">
        <Skeleton className="h-8 w-80 max-w-full" />
        <div className="space-y-2 rounded-card border bg-card p-4">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-4 w-full max-w-md" />
          ))}
          <div className="flex gap-2 pt-2">
            <Skeleton className="size-16" />
            <Skeleton className="size-16" />
          </div>
        </div>
        <Skeleton className="h-11 w-64" />
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className={i % 2 ? "ml-auto h-14 w-2/3" : "h-14 w-2/3"} />
        ))}
      </div>
      <Skeleton className="h-96 lg:col-span-4" />
    </div>
  );
}

/** MNT-05: tab bar and three job cards. */
export function CardsSkeleton() {
  return (
    <div role="status" aria-label="Loading your jobs" className="mx-auto w-full max-w-[880px]">
      <Header />
      <Skeleton className="mb-4 h-11 w-80 max-w-full" />
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="mb-4 space-y-2 rounded-card border bg-card p-4">
          <Skeleton className="h-5 w-56" />
          <Skeleton className="h-5 w-40 rounded-full" />
          <Skeleton className="h-4 w-64" />
          <Skeleton className="h-11 w-full" />
        </div>
      ))}
    </div>
  );
}

/** MNT-08: card with logo circle, two text lines, button block. */
export function LinkSkeleton() {
  return (
    <div
      role="status"
      aria-label="Opening link"
      className="mx-auto mt-[15vh] w-full max-w-[480px] space-y-4 rounded-card border bg-card p-6"
    >
      <Skeleton className="size-12 rounded-full" />
      <Skeleton className="h-5 w-3/4" />
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="h-11 w-full" />
    </div>
  );
}
