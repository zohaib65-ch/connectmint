import { mainSideGrid } from "@/components/shared/layout-classes";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// Route loading states for the Facilities, School, Documents, Rewards, Marketplace and Feedback screens: one
// configurable skeleton shaped like each screen (header, toolbar or tabs, rows of the real height, side column).

type RowShape = "square" | "round" | "plain" | "vote";

export type PageSkeletonProps = {
  label: string;
  /** Breadcrumb line above the title. */
  crumb?: boolean;
  toolbar?: boolean;
  tabs?: boolean;
  /** A wide block above the rows (balance panel, preview, summary card). */
  hero?: "panel" | "preview" | "grid";
  rows?: number;
  rowShape?: RowShape;
  rowHeight?: "h-4" | "h-16" | "h-[72px]" | "h-20";
  side?: boolean;
  /** Reading-width pages (notice, idea, survey). */
  narrow?: boolean;
};

function Row({ shape, height }: { shape: RowShape; height: string }) {
  return (
    <div className={cn("flex items-center gap-3 rounded-card border px-3", height)}>
      {shape === "square" ? <Skeleton className="size-12 shrink-0" /> : null}
      {shape === "round" ? <Skeleton className="size-11 shrink-0 rounded-full" /> : null}
      {shape === "vote" ? <Skeleton className="h-12 w-11 shrink-0" /> : null}
      <div className="flex-1 space-y-2">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-3 w-1/2" />
      </div>
    </div>
  );
}

export function PageSkeleton({ label, crumb, toolbar, tabs, hero, rows = 6, rowShape = "plain", rowHeight = "h-16", side, narrow }: PageSkeletonProps) {
  const main = (
    <div className="min-w-0 space-y-3">
      {tabs ? <Skeleton className="h-10 w-full max-w-md" /> : null}
      {toolbar ? (
        <div className="flex gap-2">
          <Skeleton className="h-11 flex-1" />
          <Skeleton className="h-11 w-28" />
        </div>
      ) : null}
      {hero === "panel" ? <Skeleton className="h-36 w-full" /> : null}
      {hero === "preview" ? <Skeleton className="aspect-[4/3] w-full" /> : null}
      {hero === "grid" ? (
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: 35 }, (_, i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </div>
      ) : null}
      {Array.from({ length: rows }, (_, i) => (
        <Row key={i} shape={rowShape} height={rowHeight} />
      ))}
    </div>
  );
  return (
    <div role="status" aria-label={label} className={cn("space-y-6", narrow && "max-w-[720px]")}>
      <div className="space-y-2">
        {crumb ? <Skeleton className="h-4 w-40" /> : null}
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      {side ? (
        <div className={mainSideGrid}>
          {main}
          <Skeleton className="h-64 w-full" />
        </div>
      ) : (
        main
      )}
    </div>
  );
}
