import { Skeleton } from "@/components/ui/skeleton";

export function PostSkeleton() {
  return (
    <div className="flex flex-col gap-3 rounded-card border border-border bg-card p-4 shadow-card" aria-hidden>
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 rounded-full" />
        <div className="flex flex-1 flex-col gap-1.5">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3 w-24" />
        </div>
      </div>
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-11/12" />
      <Skeleton className="h-4 w-2/3" />
      <div className="flex gap-2">
        <Skeleton className="h-11 w-20 rounded-full" />
        <Skeleton className="ms-auto h-11 w-28" />
      </div>
    </div>
  );
}

export function WallSkeleton() {
  return (
    <div className="flex w-full flex-col gap-4 lg:pr-[324px] 2xl:pr-[384px]" role="status" aria-label="Loading the wall">
      <Skeleton className="h-12 w-full rounded-card" />
      <PostSkeleton />
      <PostSkeleton />
      <PostSkeleton />
    </div>
  );
}

export function CommentSkeleton() {
  return (
    <div className="flex gap-3" aria-hidden>
      <Skeleton className="size-8 rounded-full" />
      <div className="flex flex-1 flex-col gap-1.5">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-4 w-full" />
      </div>
    </div>
  );
}

export function PostPageSkeleton() {
  return (
    <div className="flex w-full max-w-[960px] flex-col gap-4" role="status" aria-label="Loading the post">
      <PostSkeleton />
      {[0, 1, 2, 3].map((i) => (
        <CommentSkeleton key={i} />
      ))}
    </div>
  );
}

export function ModerationSkeleton() {
  return (
    <div className="flex flex-col gap-4" role="status" aria-label="Loading reports">
      <Skeleton className="h-11 w-64" />
      <div className="hidden flex-col gap-2 md:flex">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
      <div className="flex flex-col gap-2 md:hidden">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-20 w-full rounded-card" />
        ))}
      </div>
    </div>
  );
}
