import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div role="status" aria-label="Checking the invite" className="mx-auto flex max-w-[480px] flex-col items-center gap-4 rounded-card border p-6">
      <Skeleton className="size-18 rounded-card" />
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-6 w-56" />
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-11 w-full" />
    </div>
  );
}
